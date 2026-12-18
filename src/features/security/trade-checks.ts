/**
 * The server's own record of your trades, and what it's worth. Pure (tested).
 *
 * The referee (trade-referee.ts) can tell that a price was real and a result
 * adds up. It can't tell that a trade was typed in an hour later by someone who
 * had already seen the move: those prices are real too. So each minute the
 * server notes, by its own clock, which trades it sees open and which closed
 * (server-trade-checks.ts, table trade_checks). A trade is PROVEN when:
 *   - the server saw it open soon after it opened, and closed soon after it closed,
 *   - nothing about its entry changed in between,
 *   - its prices were real and its result adds up.
 *
 * What it can't prove: a few minutes (SEEN_SOON_MS) of hindsight, and a price
 * picked inside the minute's range. Enough for a leaderboard; say so if real
 * money ever depends on it.
 */
import { marketInfo } from "@/features/market/symbols";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import {
  checkTrade,
  exitLegs,
  type CheckResult,
  type TradeMinutes,
  type TradeVerdict,
} from "./trade-referee";

/** One trade as the server recorded it (the table's columns). */
export type TradeCheck = {
  trade_id: string;
  symbol: string;
  side: "buy" | "sell";
  entry: number;
  size: number;
  opened_at: number;
  /** When the server first saw it open (its own clock); null = it was already closed. */
  open_seen_at: number | null;
  exit: number | null;
  pnl: number | null;
  closed_at: number | null;
  close_seen_at: number | null;
  prices: CheckResult | null;
  result: CheckResult | null;
  note: string | null;
};

/**
 * The server looks once a minute, and the app sends a new trade to the cloud
 * within seconds. Three minutes leaves room for one slow or missed look.
 */
export const SEEN_SOON_MS = 3 * 60_000;
/** A trade this far ahead of the server's clock comes from a device with the wrong time. */
const CLOCK_AHEAD_MS = 60_000;
/** Wait this long after a close before judging: its minute has to finish and be published. */
export const JUDGE_AFTER_MS = 2 * 60_000;
/** With no prices by this long after the close, stop waiting: unchecked. */
export const GIVE_UP_MS = 30 * 60_000;
/** The last moment a date can hold: a time past it is damaged data the database would refuse. */
const MAX_TIME = 8.64e15;
/** Same number, allowing for how the database stores it. */
const same = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 1e-9;

/** A trade as the database hands it over: outside data, read before use. Null: not a readable trade. */
export function readSeenTrade(x: unknown, open: boolean): ClosedTrade | null {
  const t = x as ClosedTrade | null;
  if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) return null;
  if (typeof t.symbol !== "string" || !marketInfo(t.symbol)) return null;
  if (t.side !== "buy" && t.side !== "sell") return null;
  const numbers = open
    ? [t.size, t.entry, t.openedAt]
    : [t.size, t.entry, t.openedAt, t.exit, t.pnl, t.closedAt];
  if (!numbers.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  if (!(t.size > 0) || !(t.entry > 0) || !(t.openedAt > 0)) return null;
  if (t.openedAt > MAX_TIME || (!open && !(t.closedAt > 0 && t.closedAt <= MAX_TIME))) return null;
  // Part of it may be closed already: the size it opened with is what stays the same.
  const started = typeof t.startSize === "number" && t.startSize > 0 ? t.startSize : t.size;
  return { ...t, size: open ? started : t.size, fees: typeof t.fees === "number" ? t.fees : NaN };
}

/** What gets saved for a trade (see checks_save). */
export type SeenRow = {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  entry: number;
  size: number;
  opened_at: number;
  exit?: number;
  pnl?: number;
  closed_at?: number;
  prices?: CheckResult;
  result?: CheckResult;
  note?: string;
};

export function seenRow(t: ClosedTrade, open: boolean, verdict?: TradeVerdict): SeenRow {
  return {
    id: t.id,
    symbol: t.symbol,
    side: t.side,
    entry: t.entry,
    size: t.size,
    opened_at: Math.floor(t.openedAt),
    ...(open ? {} : { exit: t.exit, pnl: t.pnl, closed_at: Math.floor(t.closedAt) }),
    ...(verdict && { prices: verdict.prices, result: verdict.result, note: verdict.note }),
  };
}

/** Did the trade change after the server wrote it down? */
export function changedSince(t: ClosedTrade, c: TradeCheck): boolean {
  return (
    t.symbol !== c.symbol ||
    t.side !== c.side ||
    !same(t.entry, c.entry) ||
    !same(t.size, c.size) ||
    Math.floor(t.openedAt) !== c.opened_at ||
    (c.exit !== null && !same(t.exit, c.exit)) ||
    (c.pnl !== null && !same(t.pnl, c.pnl)) ||
    (c.closed_at !== null && Math.floor(t.closedAt) !== c.closed_at)
  );
}

/**
 * The verdict on a closed trade, or null to wait (its minute isn't finished,
 * or its prices aren't published yet).
 */
export function judgeTrade(
  t: ClosedTrade,
  known: TradeCheck | null,
  minutes: TradeMinutes | undefined,
  now: number,
): TradeVerdict | null {
  const base = { id: t.id, symbol: t.symbol };
  if (known && changedSince(t, known))
    return {
      ...base,
      prices: "unchecked",
      result: "wrong",
      note: "it changed after Jaguar's server saw it",
    };
  if (Math.max(t.openedAt, t.closedAt) > now + CLOCK_AHEAD_MS)
    return {
      ...base,
      prices: "unchecked",
      result: "unchecked",
      note: "this device's clock was ahead",
    };
  if (now < t.closedAt + JUDGE_AFTER_MS) return null;
  const verdict = checkTrade(t, minutes);
  const pricesMissing = verdict.prices === "unchecked" && exitLegs(t) !== null;
  return pricesMissing && now < t.closedAt + GIVE_UP_MS ? null : verdict;
}

export type Standing = "proven" | "late" | "wrong" | "unchecked" | "checking";

/** What a recorded trade is worth. `now` is the trade as the account has it today, if it still does. */
export function standingOf(c: TradeCheck, now?: ClosedTrade): Standing {
  if (c.prices === "wrong" || c.result === "wrong") return "wrong";
  if (now && c.closed_at !== null && changedSince(now, c)) return "wrong";
  if (c.prices === null || c.closed_at === null) return "checking";
  if (c.prices !== "ok" || c.result !== "ok") return "unchecked";
  const soon = (seen: number | null, at: number) => seen !== null && seen - at <= SEEN_SOON_MS;
  return soon(c.open_seen_at, c.opened_at) && soon(c.close_seen_at, c.closed_at)
    ? "proven"
    : "late";
}

export type RecordSummary = Record<Standing, number> & {
  /** Trades the server saw that the account no longer has (a reset, or deleted). */
  gone: number;
};

/** Count an account's recorded trades by what they're worth. */
export function summarizeChecks(
  checks: TradeCheck[],
  closed: ClosedTrade[],
  openIds: string[],
): RecordSummary {
  const byId = new Map(closed.map((t) => [t.id, t]));
  const open = new Set(openIds);
  const sum: RecordSummary = { proven: 0, late: 0, wrong: 0, unchecked: 0, checking: 0, gone: 0 };
  for (const c of checks) {
    const t = byId.get(c.trade_id);
    if (!t && !open.has(c.trade_id)) sum.gone++;
    else if (t) sum[standingOf(c, t)]++; // a trade still open has no standing yet
  }
  return sum;
}
