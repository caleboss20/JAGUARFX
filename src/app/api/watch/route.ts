/**
 * POST /api/watch: the minute watcher.
 *
 * Supabase calls this every minute (pg_cron, see supabase/migrations). It
 * checks every account saved in the cloud that has open trades or pending
 * orders and that no open Jaguar tab is watching right now, replays the
 * finished 1-minute candles since it last looked, and saves what a broker
 * would have done: stops, targets and pending orders, at the right price and
 * minute. So trades keep working with your laptop off.
 *
 * Then Hunt (features/hunt/server-hunt.ts): for people who turned on push
 * alerts, a setup that just played out again is sent to their phone.
 *
 * Only Supabase can call it: the database holds a secret that the two
 * database functions check (watch_fetch / watch_save). Without it, nothing.
 */
import { createClient } from "@supabase/supabase-js";
import { getForexCandles } from "@/features/market/forex-feed";
import { BINANCE_REST_URL, isForex } from "@/features/market/symbols";
import type { MidCandle } from "@/features/trade/catch-up";
import type { PaperState } from "@/features/trade/paper-engine";
import { checkFrom, tabIsWatching, watchAccount, watchFrom } from "@/features/trade/server-watch";
import { withHelpers } from "@/features/trade/cross-rates";
import { huntOnServer } from "@/features/hunt/server-hunt";
import { getCalendar } from "@/features/news/news-sources";
import { setSpreadNews } from "@/features/trade/news-spread";
import { securityEvent } from "@/features/security/security-events";
import { callerOf } from "@/lib/rate-limit";
import { toBar } from "@/features/charting/bars";

export const maxDuration = 60;

const MIN = 60_000;
/** Hunt starts no new work after this long (the whole call has maxDuration seconds). */
const HUNT_BUDGET_MS = 40_000;

type Row = {
  user_id: string;
  key: string;
  value: string;
  updated_at: string;
  heartbeat: string | null;
  checked_to: number | null;
};

/** Finished candles from `from` to `to`: 1-minute ones, bigger for long gaps. */
async function candles(symbol: string, from: number, to: number) {
  const gap = to - from;
  const [interval, barMs] =
    gap <= 16 * 60 * MIN
      ? (["1m", MIN] as const)
      : gap <= 10 * 1440 * MIN
        ? (["15m", 15 * MIN] as const)
        : (["1h", 60 * MIN] as const);
  let start = Math.floor(from / barMs) * barMs;
  const out: MidCandle[] = [];
  for (let page = 0; page < 10 && start < to; page++) {
    const rows: (string | number)[][] = isForex(symbol)
      ? await getForexCandles(symbol, interval, { limit: 1000, from: start, to })
      : await fetch(
          `${BINANCE_REST_URL}/klines?${new URLSearchParams({
            symbol,
            interval,
            limit: "1000",
            startTime: String(start),
            endTime: String(to),
          })}`,
          { cache: "no-store" },
        ).then((r) => {
          if (!r.ok) throw new Error(`Binance ${r.status}`);
          return r.json();
        });
    const fresh = rows.filter((r) => Number(r[0]) >= start);
    if (!fresh.length) break;
    // Outside data: a candle with a missing, zero or impossible price is left out
    // (toBar, the chart's own check), so it can never close a trade.
    for (const r of fresh) {
      const bar = toBar(r);
      if (bar)
        out.push({
          time: bar.time,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        });
    }
    start = Number(fresh[fresh.length - 1][0]) + barMs;
    if (fresh.length < 1000) break;
  }
  return { candles: out.filter((c) => c.time + barMs <= to), barMs };
}

export async function POST(request: Request) {
  const secret = request.headers.get("x-watch-secret");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({ error: "Not allowed" }, { status: 401 });
  if (!secret) {
    await securityEvent("watch-secret", {
      route: "watch",
      address: callerOf(request),
      note: "no secret",
    });
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await sb.rpc("watch_fetch", { secret });
  if (error) {
    // The database refused the secret (or was unreachable: the note says which).
    const refused = /not allowed/i.test(error.message);
    if (refused)
      await securityEvent("watch-secret", {
        route: "watch",
        address: callerOf(request),
        note: "wrong secret",
      });
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }

  const now = Date.now();
  // Wider spreads around big news, the same as in the app (news-spread.ts).
  setSpreadNews((await getCalendar().catch(() => null)) ?? []);
  // Accounts an open tab is watching right now are left to the tab.
  const rows = (data as Row[]).filter((r) => !tabIsWatching(r.heartbeat, now));
  const jobs = rows.flatMap((r) => {
    try {
      const state = JSON.parse(r.value) as PaperState;
      const checkedTo = checkFrom(
        state,
        Math.max(r.checked_to ?? 0, r.heartbeat ? Date.parse(r.heartbeat) : 0),
      );
      return [{ row: r, state, checkedTo }];
    } catch {
      return [];
    }
  });

  // One fetch per market, from the earliest moment anyone needs.
  const earliest = new Map<string, number>();
  for (const j of jobs) {
    const w = watchFrom(j.state, j.checkedTo);
    for (const x of [...w.positions, ...w.orders])
      // A cross pair's helper too (GBP/JPY needs USD/JPY for its dollar amounts).
      for (const symbol of withHelpers([x.symbol]))
        earliest.set(symbol, Math.min(earliest.get(symbol) ?? Infinity, x.from));
  }
  const prices = new Map<string, { candles: MidCandle[]; barMs: number }>();
  await Promise.all(
    [...earliest].map(async ([symbol, from]) => {
      if (now - from < 2 * MIN) return; // nothing finished to check yet
      try {
        prices.set(symbol, await candles(symbol, from, now));
      } catch (e) {
        console.error(`[watch] candles ${symbol}:`, e);
      }
    }),
  );

  let closed = 0;
  let filled = 0;
  let saved = 0;
  for (const j of jobs) {
    // Stops, targets, pending orders and (for a challenge) the firm's loss limits.
    // Checked up to the end of the last candle every market has (all of them, or none).
    const r = watchAccount(j.state, prices, j.checkedTo, now);
    const state = r.state;
    const changed = state !== j.state;
    closed += r.closed.length;
    filled += r.filled.length;
    const upTo = r.upTo;
    const checked = Number.isFinite(upTo) ? Math.max(j.checkedTo, upTo) : j.checkedTo;
    if (checked === j.checkedTo && !changed) continue;
    const { data: ok } = await sb.rpc("watch_save", {
      secret,
      uid: j.row.user_id,
      k: j.row.key,
      v: changed ? JSON.stringify(state) : null,
      expected: j.row.updated_at,
      checked,
    });
    if (ok) saved++;
  }

  // Hunt: alerts on phones for setups that just played out (after trades,
  // which matter more; it never throws).
  const hunt = await huntOnServer(sb, secret, now, now + HUNT_BUDGET_MS);

  return Response.json({ accounts: jobs.length, closed, filled, saved, hunt });
}
