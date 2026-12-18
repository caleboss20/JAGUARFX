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
 * Then trade checks (features/security/server-trade-checks.ts): the server's own
 * record of each trade opening and closing, so a result can be trusted later.
 *
 * Then Hunt (features/hunt/server-hunt.ts): for people who turned on push
 * alerts, a setup that just played out again is sent to their phone. Then
 * indicator alerts (features/indicator-alerts/server-indicator-alerts.ts).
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
import { indicatorAlertsOnServer } from "@/features/indicator-alerts/server-indicator-alerts";
import { getCalendar } from "@/features/news/news-sources";
import { setSpreadNews } from "@/features/trade/news-spread";
import { securityEvent } from "@/features/security/security-events";
import { checkTradesOnServer } from "@/features/security/server-trade-checks";
import { callerOf } from "@/lib/rate-limit";
import { toBar } from "@/features/charting/bars";
import { planWatchFetches, tooBigToWatch, type WatchTier } from "@/features/trade/watch-fetch-plan";

export const maxDuration = 60;

const MIN = 60_000;
/** Trade checks start no new work after this long. */
const CHECKS_BUDGET_MS = 25_000;
/** Hunt starts no new work after this long (the whole call has maxDuration seconds). */
const HUNT_BUDGET_MS = 40_000;
/** Give up on a slow Binance page after this long, so one market can't use up the whole minute. */
const PRICE_TIMEOUT_MS = 10_000;

type Row = {
  user_id: string;
  key: string;
  value: string;
  updated_at: string;
  heartbeat: string | null;
  checked_to: number | null;
};

/** Finished candles of one market at one size, from `from` to `to` (at most 10 pages). */
async function candles(symbol: string, tier: WatchTier, from: number, to: number) {
  const { interval, barMs } = tier;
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
          { cache: "no-store", signal: AbortSignal.timeout(PRICE_TIMEOUT_MS) },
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
  const oversized: string[] = [];
  const jobs = rows.flatMap((r) => {
    try {
      const state = JSON.parse(r.value) as PaperState;
      // Saved data is untrusted: an account edited to hold thousands of trades is skipped.
      if (tooBigToWatch(state)) {
        oversized.push(r.user_id);
        return [];
      }
      const checkedTo = checkFrom(
        state,
        Math.max(r.checked_to ?? 0, r.heartbeat ? Date.parse(r.heartbeat) : 0),
      );
      return [{ row: r, state, checkedTo }];
    } catch {
      return [];
    }
  });

  for (const id of oversized)
    await securityEvent("watch-oversize", { route: "watch", note: `user ${id.slice(0, 8)}` });

  // One fetch per known market and candle size (watch-fetch-plan.ts: saved
  // accounts are untrusted, so one can't flood a provider or coarsen others' candles).
  const plan = planWatchFetches(
    jobs.map((j) => {
      const w = watchFrom(j.state, j.checkedTo);
      // A cross pair's helper too (GBP/JPY needs USD/JPY for its dollar amounts).
      return [...w.positions, ...w.orders].flatMap((x) =>
        withHelpers([x.symbol]).map((symbol) => ({ symbol, from: x.from })),
      );
    }),
    now,
  );
  const fetched = new Map<string, { candles: MidCandle[]; barMs: number }>();
  await Promise.all(
    [...plan.fetches].map(async ([key, f]) => {
      if (now - f.from < 2 * MIN) return; // nothing finished to check yet
      try {
        fetched.set(key, await candles(f.symbol, f.tier, f.from, now));
      } catch (e) {
        console.error(`[watch] candles ${f.symbol} ${f.tier.interval}:`, e);
      }
    }),
  );

  let closed = 0;
  let filled = 0;
  let saved = 0;
  for (const [i, j] of jobs.entries()) {
    // This account's own candles: each of its markets at its own candle size.
    const prices = new Map(
      [...plan.uses[i]].flatMap(([symbol, key]) => {
        const got = fetched.get(key);
        return got ? [[symbol, got] as const] : [];
      }),
    );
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

  // Note which trades opened and closed this minute, and check the closed ones
  // against real prices (before Hunt: how soon a trade is seen is the point).
  const checks = await checkTradesOnServer(sb, secret, now, now + CHECKS_BUDGET_MS);

  // Hunt: alerts on phones for setups that just played out (after trades,
  // which matter more; it never throws).
  const hunt = await huntOnServer(sb, secret, now, now + HUNT_BUDGET_MS);

  // Indicator alerts ("RSI fell below 30"), in what's left of the same budget.
  const indicators = await indicatorAlertsOnServer(sb, secret, now, now + HUNT_BUDGET_MS);

  return Response.json({ accounts: jobs.length, closed, filled, saved, checks, hunt, indicators });
}
