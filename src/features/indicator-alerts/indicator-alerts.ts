/**
 * Indicator alerts: "tell me when RSI falls below 30 on BTC, 1 hour".
 *
 * Pure rules (tested), shared by the two places that check them:
 *   1. the open tab      use-indicator-alerts.ts (sound and a pop-up)
 *   2. the server        server-indicator-alerts.ts (your phone, tab or no tab)
 *
 * Alerts are checked on CLOSED candles only. While a candle is still moving an
 * indicator can cross a level and come back, so an alert then would often be
 * false. The cost is waiting for the candle to close, which the form says.
 *
 * An alert rings when the line CROSSES: on the other side at the candle
 * before, past it at this one. An RSI that has been under 30 for hours
 * doesn't ring until it goes back over 30 and falls below it again.
 */
import { bucketStart, intervalSpec, marketInfo } from "@/features/market/symbols";
import { ema, macd, rsi, type Series } from "@/features/trade/chart-studies";
import { formatQuote } from "@/lib/format";

/** The line goes from below to above, or from above to below. */
export type Cross = "above" | "below";

export type IndicatorRule =
  | { kind: "rsi"; length: number; level: number; cross: Cross }
  | { kind: "price-ema"; length: number; cross: Cross }
  | { kind: "ema-cross"; fast: number; slow: number; cross: Cross }
  | { kind: "macd"; cross: Cross };

export type IndicatorAlert = {
  id: string;
  symbol: string;
  interval: string;
  rule: IndicatorRule;
  /** Ring every time it happens, not just once. */
  repeat?: boolean;
  /** When it was set (ms): candles that closed before this never ring it. */
  createdAt: number;
  /** The candle (open time, ms) it last rang on. */
  rangAt?: number;
};

export const INDICATOR_ALERTS_KEY = "jaguar-indicator-alerts";
/** Alerts one person can keep: each market and timeframe is one price request a candle. */
export const MAX_INDICATOR_ALERTS = 30;
/** Candles read for a check: enough for a 200 EMA to settle near the chart's own. */
export const ALERT_BARS = 600;
/** Timeframes offered (a 1-minute signal is mostly noise, and is gone before a phone rings). */
export const ALERT_INTERVALS = ["5m", "15m", "30m", "1h", "4h", "1d"] as const;
/** The usual MACD settings, the same as the chart's. */
const MACD = { fast: 12, slow: 26, signal: 9 } as const;
const LENGTH = { min: 2, max: 200 } as const;

export type ClosedBar = { t: number; c: number };

/** The rules someone can start from, with the usual settings. */
export const RULE_STARTS: { label: string; rule: IndicatorRule }[] = [
  { label: "RSI crosses a level", rule: { kind: "rsi", length: 14, level: 30, cross: "below" } },
  { label: "Price crosses an EMA", rule: { kind: "price-ema", length: 50, cross: "above" } },
  { label: "Two EMAs cross", rule: { kind: "ema-cross", fast: 20, slow: 50, cross: "above" } },
  { label: "MACD crosses its signal", rule: { kind: "macd", cross: "above" } },
];

const isLength = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= LENGTH.min && (n as number) <= LENGTH.max;

/** Why a rule can't work, in plain words, or null when it's fine. */
export function ruleProblem(r: IndicatorRule): string | null {
  const badLength = `Use a whole number from ${LENGTH.min} to ${LENGTH.max}.`;
  if (r.kind === "rsi") {
    if (!isLength(r.length)) return badLength;
    return r.level > 0 && r.level < 100 ? null : "RSI runs from 0 to 100: pick a level between.";
  }
  if (r.kind === "price-ema") return isLength(r.length) ? null : badLength;
  if (r.kind === "ema-cross") {
    if (!isLength(r.fast) || !isLength(r.slow)) return badLength;
    return r.fast < r.slow ? null : "The fast EMA needs a smaller number than the slow one.";
  }
  return null;
}

const KINDS: readonly string[] = ["rsi", "price-ema", "ema-cross", "macd"];

/**
 * A saved alert read back (it's outside data on the server, and can be damaged
 * here). Only a market and timeframe on Jaguar's own lists pass, so a saved
 * alert can never make the server ask for anything else.
 */
export function isSavedAlert(x: unknown): x is IndicatorAlert {
  const a = x as IndicatorAlert | null;
  if (!a || typeof a !== "object" || typeof a.id !== "string" || !a.id || a.id.length > 80)
    return false;
  if (typeof a.symbol !== "string" || !marketInfo(a.symbol)) return false;
  if (!(ALERT_INTERVALS as readonly string[]).includes(a.interval)) return false;
  if (!Number.isFinite(a.createdAt)) return false;
  if (a.rangAt !== undefined && !Number.isFinite(a.rangAt)) return false;
  const r = a.rule;
  if (!r || typeof r !== "object" || (r.cross !== "above" && r.cross !== "below")) return false;
  return KINDS.includes(r.kind) && ruleProblem(r) === null;
}

/** The saved list as text, read back: damaged data is an empty list, odd items are left out. */
export function parseAlerts(raw: string | null | undefined): IndicatorAlert[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(isSavedAlert).slice(0, MAX_INDICATOR_ALERTS) : [];
  } catch {
    return [];
  }
}

/** Is it still waiting to ring? */
export const isWaiting = (a: IndicatorAlert) => !!a.repeat || a.rangAt === undefined;

/** The chart an alert looks at, as one text: alerts on the same chart share one request. */
export const chartOf = (a: Pick<IndicatorAlert, "symbol" | "interval">) =>
  `${a.symbol}|${a.interval}`;

/** One ring: an alert and the candle it rang on. */
export const ringKey = (id: string, candle: number) => `${id}|${candle}`;

/** The moving line and what it has to cross, candle by candle. */
function linesOf(r: IndicatorRule, closes: number[]): { line: Series; other: Series } {
  switch (r.kind) {
    case "rsi":
      return { line: rsi(closes, r.length), other: closes.map(() => r.level) };
    case "price-ema":
      return { line: closes, other: ema(closes, r.length) };
    case "ema-cross":
      return { line: ema(closes, r.fast), other: ema(closes, r.slow) };
    case "macd": {
      const m = macd(closes, MACD.fast, MACD.slow, MACD.signal);
      return { line: m.line, other: m.signal };
    }
  }
}

/** Did the rule happen on the last of these candles? Too few candles to know: no. */
export function crossedOnLast(r: IndicatorRule, closes: number[]): boolean {
  const { line, other } = linesOf(r, closes);
  const i = closes.length - 1;
  const [before, beforeOther, now, nowOther] = [line[i - 1], other[i - 1], line[i], other[i]];
  if (before == null || beforeOther == null || now == null || nowOther == null) return false;
  return r.cross === "above"
    ? before <= beforeOther && now > nowOther
    : before >= beforeOther && now < nowOther;
}

/**
 * The candle this alert rings on now, or null. `bars` are closed candles,
 * oldest first. Besides the cross itself:
 *   - the candle is the newest one that could have closed (no old news after
 *     a weekend, or from a provider running behind),
 *   - it closed after the alert was set,
 *   - the alert hasn't already rung on it, or for good.
 * `again` is for the server: the open tab may have rung on this same candle
 * first, and the phone should still hear about it.
 */
export function ringsOn(
  a: IndicatorAlert,
  bars: ClosedBar[],
  now: number,
  again = false,
): number | null {
  const ms = intervalSpec(a.interval)?.ms;
  const candle = bars.at(-1)?.t;
  if (!ms || candle === undefined) return null;
  if (candle !== bucketStart(now, ms) - ms) return null;
  if (candle + ms <= a.createdAt) return null;
  if (a.rangAt !== undefined) {
    const sameCandle = again && a.rangAt === candle;
    if (!sameCandle && (!a.repeat || a.rangAt >= candle)) return null;
  }
  const closes = bars.map((b) => b.c);
  return crossedOnLast(a.rule, closes) ? candle : null;
}

/** "RSI (14) falls below 30", or "fell below" once it has happened. */
export function ruleWords(r: IndicatorRule, past = false): string {
  const up = past ? "rose above" : "rises above";
  const down = past ? "fell below" : "falls below";
  const move = r.cross === "above" ? up : down;
  switch (r.kind) {
    case "rsi":
      return `RSI (${r.length}) ${move} ${r.level}`;
    case "price-ema":
      return `Price ${past ? "closed" : "closes"} ${r.cross} the ${r.length} EMA`;
    case "ema-cross":
      return `The ${r.fast} EMA ${move} the ${r.slow} EMA`;
    case "macd":
      return `MACD ${move} its signal line`;
  }
}

/** "BTC/USDT 1h". */
export function alertChart(a: Pick<IndicatorAlert, "symbol" | "interval">): string {
  const name = marketInfo(a.symbol)?.displayName ?? a.symbol;
  return `${name} ${intervalSpec(a.interval)?.label ?? a.interval}`;
}

/** The notification: what happened and the price then. It never says what to do about it. */
export function ringWords(a: IndicatorAlert, close: number): { title: string; body: string } {
  return {
    title: `${alertChart(a)}: ${ruleWords(a.rule, true)}`,
    body: `The candle closed at ${formatQuote(close)}. Look at the chart before you decide.`,
  };
}

export const indicatorAlertHref = (a: Pick<IndicatorAlert, "symbol">) =>
  `/trade?symbol=${encodeURIComponent(a.symbol)}`;

/** The list with these alerts marked as rung on their candle. */
export function markRung(
  list: IndicatorAlert[],
  rung: { id: string; candle: number }[],
): IndicatorAlert[] {
  const at = new Map(rung.map((r) => [r.id, r.candle]));
  return list.map((a) => (at.has(a.id) ? { ...a, rangAt: at.get(a.id) } : a));
}
