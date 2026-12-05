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
 * Only Supabase can call it: the database holds a secret that the two
 * database functions check (watch_fetch / watch_save). Without it, nothing.
 */
import { createClient } from "@supabase/supabase-js";
import { getForexCandles } from "@/features/market/forex-feed";
import { BINANCE_REST_URL, isForex } from "@/features/market/symbols";
import type { MidCandle } from "@/features/trade/catch-up";
import type { PaperState } from "@/features/trade/paper-engine";
import { watchFrom, watchMarket } from "@/features/trade/server-watch";

export const maxDuration = 60;

const MIN = 60_000;
/** An open Jaguar tab says it's watching at least this often. */
const TAB_WATCHING_MS = 2 * MIN;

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
    for (const r of fresh)
      out.push({ time: Number(r[0]), open: +r[1], high: +r[2], low: +r[3], close: +r[4] });
    start = Number(fresh[fresh.length - 1][0]) + barMs;
    if (fresh.length < 1000) break;
  }
  return { candles: out.filter((c) => c.time + barMs <= to), barMs };
}

export async function POST(request: Request) {
  const secret = request.headers.get("x-watch-secret");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!secret || !url || !key) return Response.json({ error: "Not allowed" }, { status: 401 });
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await sb.rpc("watch_fetch", { secret });
  if (error) return Response.json({ error: "Not allowed" }, { status: 403 });

  const now = Date.now();
  // Accounts an open tab is watching right now are left to the tab.
  const rows = (data as Row[]).filter(
    (r) => !r.heartbeat || now - Date.parse(r.heartbeat) > TAB_WATCHING_MS,
  );
  const jobs = rows.flatMap((r) => {
    try {
      const state = JSON.parse(r.value) as PaperState;
      const checkedTo = Math.max(r.checked_to ?? 0, r.heartbeat ? Date.parse(r.heartbeat) : 0);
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
      earliest.set(x.symbol, Math.min(earliest.get(x.symbol) ?? Infinity, x.from));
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
    let state = j.state;
    let changed = false;
    // Checked up to the end of the last candle every market has (all of them, or none).
    let upTo = Infinity;
    const symbols = new Set([...state.positions, ...state.pending].map((x) => x.symbol));
    for (const symbol of symbols) {
      const p = prices.get(symbol);
      if (!p?.candles.length) {
        upTo = -Infinity;
        continue;
      }
      const r = watchMarket(state, symbol, p.candles, p.barMs, j.checkedTo);
      if (r.closed.length || r.filled.length) {
        state = r.state;
        changed = true;
        closed += r.closed.length;
        filled += r.filled.length;
      }
      const last = p.candles[p.candles.length - 1];
      upTo = Math.min(upTo, last.time + p.barMs);
    }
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

  return Response.json({ accounts: jobs.length, closed, filled, saved });
}
