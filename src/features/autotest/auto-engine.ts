/**
 * Automatic backtesting: describe a strategy in plain blocks, then run it over
 * years of real candles in one go. Pure functions (auto-engine.test.ts).
 *
 *   Entry     ALL the chosen conditions are true at a candle's close
 *             (for shorts, each condition is mirrored: "crosses above"
 *             becomes "crosses below", "RSI under 30" becomes "over 70")
 *   Fill      at the NEXT candle's open: no peeking at a close you can't
 *             trade on
 *   Stop      ATR x N, a % of price, or the recent swing low / high
 *   Target    reward : risk (e.g. 2 = 1:2), or none
 *   Exit      stop or target (stop first when one candle touches both,
 *             gaps fill at the open), or the opposite signal, or after N
 *             candles if you choose
 *   Size      risk a % of the balance at the stop, like the Trade screen
 *   Fees      a % of the trade's size, paid on entry and on exit
 *
 * One trade at a time.
 */
import {
  atr,
  bollinger,
  donchian,
  ema,
  macd,
  rsi,
  sma,
  supertrend,
  type Series,
} from "@/features/trade/chart-studies";
import {
  exitOn,
  sizeFor,
  targetFor,
  type Bar,
  type ExitReason,
  type Side,
} from "@/features/backtest/backtest-engine";
import { quoteToUsd, withRates, type RateSource } from "@/features/market/symbols";

export type Condition =
  | { kind: "ma-cross"; ma: "ema" | "sma"; fast: number; slow: number }
  | { kind: "price-vs-ma"; ma: "ema" | "sma"; length: number }
  | { kind: "rsi-level"; length: number; level: number }
  | { kind: "rsi-cross"; length: number; level: number }
  | { kind: "macd-cross"; fast: number; slow: number; signal: number }
  | { kind: "breakout"; length: number }
  | { kind: "supertrend-flip"; length: number; mult: number }
  | { kind: "bollinger-touch"; length: number; mult: number }
  | { kind: "hours"; from: number; to: number };

export type Strategy = {
  name: string;
  direction: "long" | "short" | "both";
  conditions: Condition[];
  stop:
    | { kind: "atr"; length: number; mult: number }
    | { kind: "percent"; pct: number }
    | { kind: "swing"; length: number };
  /** Reward : risk, e.g. 2 for 1:2. 0 = no target. */
  rr: number;
  exitOnOpposite: boolean;
  /** Close after this many candles (0 = never). */
  maxBars: number;
  riskPct: number;
  /** % of the trade's size paid on entry and again on exit. */
  feePct: number;
  startBalance: number;
};

export type AutoTrade = {
  id: string;
  side: Side;
  entry: number;
  stop: number;
  target?: number;
  size: number;
  risk: number;
  /** ms */
  openedAt: number;
  closedAt: number;
  exit: number;
  reason: ExitReason | "signal" | "time";
  fees: number;
  pnl: number;
  r: number;
};

/** Plain words for a condition (long side), for the builder and the results. */
export function describe(c: Condition): string {
  const MA = (m: string) => m.toUpperCase();
  switch (c.kind) {
    case "ma-cross":
      return `${MA(c.ma)} ${c.fast} crosses above ${MA(c.ma)} ${c.slow}`;
    case "price-vs-ma":
      return `Price is above the ${MA(c.ma)} ${c.length}`;
    case "rsi-level":
      return `RSI ${c.length} is under ${c.level}`;
    case "rsi-cross":
      return `RSI ${c.length} crosses back above ${c.level}`;
    case "macd-cross":
      return `MACD crosses above its signal line`;
    case "breakout":
      return `Close breaks the highest high of the last ${c.length} candles`;
    case "supertrend-flip":
      return `Supertrend (${c.length}, ${c.mult}) turns up`;
    case "bollinger-touch":
      return `Price closes below the lower Bollinger band (${c.length}, ${c.mult})`;
    case "hours":
      return `Only between ${String(c.from).padStart(2, "0")}:00 and ${String(c.to).padStart(2, "0")}:00`;
  }
}

/** The same idea for shorts, so a beginner sees exactly what a short waits for. */
export function describeShort(c: Condition): string {
  const MA = (m: string) => m.toUpperCase();
  switch (c.kind) {
    case "ma-cross":
      return `${MA(c.ma)} ${c.fast} crosses below ${MA(c.ma)} ${c.slow}`;
    case "price-vs-ma":
      return `Price is below the ${MA(c.ma)} ${c.length}`;
    case "rsi-level":
      return `RSI ${c.length} is over ${100 - c.level}`;
    case "rsi-cross":
      return `RSI ${c.length} crosses back below ${100 - c.level}`;
    case "macd-cross":
      return `MACD crosses below its signal line`;
    case "breakout":
      return `Close breaks the lowest low of the last ${c.length} candles`;
    case "supertrend-flip":
      return `Supertrend (${c.length}, ${c.mult}) turns down`;
    case "bollinger-touch":
      return `Price closes above the upper Bollinger band (${c.length}, ${c.mult})`;
    case "hours":
      return describe(c);
  }
}

const closes = (bars: Bar[]) => bars.map((b) => b.close);
const crossUp = (a: Series, b: Series, i: number) =>
  i > 0 &&
  a[i] !== null &&
  b[i] !== null &&
  a[i - 1] !== null &&
  b[i - 1] !== null &&
  a[i - 1]! <= b[i - 1]! &&
  a[i]! > b[i]!;
const crossDown = (a: Series, b: Series, i: number) =>
  i > 0 &&
  a[i] !== null &&
  b[i] !== null &&
  a[i - 1] !== null &&
  b[i - 1] !== null &&
  a[i - 1]! >= b[i - 1]! &&
  a[i]! < b[i]!;

/** Each condition, precomputed over all candles: [long signal, short signal] per candle. */
function signals(c: Condition, bars: Bar[]): { long: boolean[]; short: boolean[] } {
  const n = bars.length;
  const long = new Array<boolean>(n).fill(false);
  const short = new Array<boolean>(n).fill(false);
  const cl = closes(bars);
  const maOf = (m: "ema" | "sma", len: number): Series =>
    m === "ema" ? ema(cl, len) : sma(cl, len);
  switch (c.kind) {
    case "ma-cross": {
      const f = maOf(c.ma, c.fast);
      const s = maOf(c.ma, c.slow);
      for (let i = 0; i < n; i++) {
        long[i] = crossUp(f, s, i);
        short[i] = crossDown(f, s, i);
      }
      break;
    }
    case "price-vs-ma": {
      const m = maOf(c.ma, c.length);
      for (let i = 0; i < n; i++) {
        long[i] = m[i] !== null && cl[i] > m[i]!;
        short[i] = m[i] !== null && cl[i] < m[i]!;
      }
      break;
    }
    case "rsi-level": {
      const r = rsi(cl, c.length);
      for (let i = 0; i < n; i++) {
        long[i] = r[i] !== null && r[i]! < c.level;
        short[i] = r[i] !== null && r[i]! > 100 - c.level;
      }
      break;
    }
    case "rsi-cross": {
      const r = rsi(cl, c.length);
      const lo: Series = r.map(() => c.level);
      const hi: Series = r.map(() => 100 - c.level);
      for (let i = 0; i < n; i++) {
        long[i] = crossUp(r, lo, i);
        short[i] = crossDown(r, hi, i);
      }
      break;
    }
    case "macd-cross": {
      const m = macd(cl, c.fast, c.slow, c.signal);
      for (let i = 0; i < n; i++) {
        long[i] = crossUp(m.line, m.signal, i);
        short[i] = crossDown(m.line, m.signal, i);
      }
      break;
    }
    case "breakout": {
      // Highest high / lowest low of the candles BEFORE this one.
      const d = donchian(bars, c.length);
      for (let i = 1; i < n; i++) {
        long[i] = d.upper[i - 1] !== null && cl[i] > d.upper[i - 1]!;
        short[i] = d.lower[i - 1] !== null && cl[i] < d.lower[i - 1]!;
      }
      break;
    }
    case "supertrend-flip": {
      const st = supertrend(bars, c.length, c.mult);
      for (let i = 1; i < n; i++) {
        long[i] = st.up[i] === true && st.up[i - 1] === false;
        short[i] = st.up[i] === false && st.up[i - 1] === true;
      }
      break;
    }
    case "bollinger-touch": {
      const b = bollinger(cl, c.length, c.mult);
      for (let i = 0; i < n; i++) {
        long[i] = b.lower[i] !== null && cl[i] < b.lower[i]!;
        short[i] = b.upper[i] !== null && cl[i] > b.upper[i]!;
      }
      break;
    }
    case "hours": {
      for (let i = 0; i < n; i++) {
        const h = new Date(bars[i].time * 1000).getUTCHours();
        const ok = c.from <= c.to ? h >= c.from && h < c.to : h >= c.from || h < c.to;
        long[i] = ok;
        short[i] = ok;
      }
      break;
    }
  }
  return { long, short };
}

/** Where the stop goes for an entry at `price` after candle i (its ATR / swing). */
function stopFor(
  s: Strategy,
  side: Side,
  price: number,
  bars: Bar[],
  i: number,
  atrs: Series,
): number | null {
  const d = side === "buy" ? 1 : -1;
  switch (s.stop.kind) {
    case "atr": {
      const a = atrs[i];
      return a === null ? null : price - d * a * s.stop.mult;
    }
    case "percent":
      return price * (1 - (d * s.stop.pct) / 100);
    case "swing": {
      if (i - s.stop.length + 1 < 0) return null;
      const win = bars.slice(i - s.stop.length + 1, i + 1);
      const level =
        d > 0 ? Math.min(...win.map((b) => b.low)) : Math.max(...win.map((b) => b.high));
      return level;
    }
  }
}

export type AutoResult = {
  trades: AutoTrade[];
  endBalance: number;
  bars: number;
  from: number;
  to: number;
};

/**
 * Run the strategy over the candles (time in UNIX seconds, oldest first).
 * Results in money use the market's quote conversion, like the Trade screen.
 */
export function runStrategy(
  symbol: string,
  bars: Bar[],
  s: Strategy,
  /** Cross pairs: helper rates at a candle's time in seconds (cross-rates.ts). */
  ratesFor?: (timeSec: number) => RateSource,
): AutoResult {
  const n = bars.length;
  // Money at candle i uses the helper rate of that candle (GBP/JPY: USD/JPY then).
  const atBar = <T>(i: number, work: () => T): T =>
    ratesFor ? withRates(ratesFor(bars[i].time), work) : work();
  const sigs = s.conditions.map((c) => signals(c, bars));
  const all = (side: "long" | "short", i: number) =>
    sigs.length > 0 && sigs.every((g) => g[side][i]);
  const atrs = s.stop.kind === "atr" ? atr(bars, s.stop.length) : [];
  const trades: AutoTrade[] = [];
  let balance = s.startBalance;
  let open:
    | (Omit<AutoTrade, "closedAt" | "exit" | "reason" | "fees" | "pnl" | "r"> & {
        bar: number;
        /** Paid at entry, in dollars at that candle's rate. */
        entryFee: number;
      })
    | null = null;
  const fee = (price: number, size: number) =>
    (price * size * quoteToUsd(symbol, price) * s.feePct) / 100;

  const close = (exit: number, bar: number, reason: AutoTrade["reason"]) => {
    if (!open) return;
    const d = open.side === "buy" ? 1 : -1;
    const o = open;
    const gross = atBar(bar, () => (exit - o.entry) * d * o.size * quoteToUsd(symbol, exit));
    const fees = o.entryFee + atBar(bar, () => fee(exit, o.size));
    const pnl = gross - fees;
    balance += pnl;
    const { bar: _b, entryFee: _f, ...t } = open;
    void _b;
    void _f;
    trades.push({
      ...t,
      closedAt: bars[bar].time * 1000,
      exit,
      reason,
      fees,
      pnl,
      r: t.risk > 0 ? pnl / t.risk : 0,
    });
    open = null;
  };

  for (let i = 0; i < n; i++) {
    // 1. Manage the open trade on candle i (it opened on an earlier candle's next open).
    if (open && i > open.bar) {
      const hit = exitOn(
        {
          id: open.id,
          side: open.side,
          entry: open.entry,
          stop: open.stop,
          target: open.target,
          size: open.size,
          risk: open.risk,
          openedAt: 0,
        },
        bars[i],
      );
      if (hit) close(hit.exit, i, hit.reason);
      else if (s.maxBars > 0 && i - open.bar >= s.maxBars) close(bars[i].close, i, "time");
      else if (s.exitOnOpposite && all(open.side === "buy" ? "short" : "long", i))
        close(bars[i].close, i, "signal");
    }
    // 2. A signal at candle i's close opens at candle i+1's open.
    if (!open && balance > 0 && i < n - 1) {
      const wantLong = s.direction !== "short" && all("long", i);
      const wantShort = s.direction !== "long" && all("short", i);
      const side: Side | null = wantLong ? "buy" : wantShort ? "sell" : null;
      if (side) {
        const entry = bars[i + 1].open;
        const stop = stopFor(s, side, entry, bars, i, atrs);
        const d = side === "buy" ? 1 : -1;
        if (stop !== null && (entry - stop) * d > 0) {
          const risk = (balance * s.riskPct) / 100;
          const size = atBar(i + 1, () => sizeFor(symbol, risk, entry, stop));
          if (size > 0)
            open = {
              id: `a${i}`,
              side,
              entry,
              stop,
              target: s.rr > 0 ? targetFor(side, entry, stop, s.rr) : undefined,
              size,
              risk,
              openedAt: bars[i + 1].time * 1000,
              bar: i + 1,
              entryFee: atBar(i + 1, () => fee(entry, size)),
            };
        }
      }
    }
    // The entry candle itself can already hit the stop or target.
    if (open && open.bar === i + 1 && i + 1 < n) {
      const hit = exitOn(
        {
          id: open.id,
          side: open.side,
          entry: open.entry,
          stop: open.stop,
          target: open.target,
          size: open.size,
          risk: open.risk,
          openedAt: 0,
        },
        { ...bars[i + 1], open: open.entry },
      );
      if (hit) close(hit.exit, i + 1, hit.reason);
    }
  }
  // Still open at the end: closed at the last candle's close, so every trade counts.
  if (open) close(bars[n - 1].close, n - 1, "time");
  return {
    trades,
    endBalance: balance,
    bars: n,
    from: (bars[0]?.time ?? 0) * 1000,
    to: (bars[n - 1]?.time ?? 0) * 1000,
  };
}

export const DEFAULTS: Omit<Strategy, "name" | "conditions" | "direction"> = {
  stop: { kind: "atr", length: 14, mult: 1.5 },
  rr: 2,
  exitOnOpposite: false,
  maxBars: 0,
  riskPct: 1,
  feePct: 0.05,
  startBalance: 10_000,
};

/** One-click starting points, each explained in a sentence. */
export const PRESETS: (Strategy & { about: string })[] = [
  {
    ...DEFAULTS,
    name: "Trend cross",
    about: "Buy when the fast average crosses above the slow one, but only in an uptrend.",
    direction: "both",
    conditions: [
      { kind: "ma-cross", ma: "ema", fast: 20, slow: 50 },
      { kind: "price-vs-ma", ma: "ema", length: 200 },
    ],
  },
  {
    ...DEFAULTS,
    name: "Pullback in a trend",
    about: "In an uptrend, buy when RSI dips and turns back up: buying the dip.",
    direction: "both",
    conditions: [
      { kind: "price-vs-ma", ma: "ema", length: 200 },
      { kind: "rsi-cross", length: 14, level: 35 },
    ],
  },
  {
    ...DEFAULTS,
    name: "Breakout",
    about: "Buy when price closes above the highest high of the last 20 candles.",
    direction: "both",
    conditions: [{ kind: "breakout", length: 20 }],
    rr: 3,
  },
  {
    ...DEFAULTS,
    name: "Supertrend",
    about: "Follow the Supertrend: in when it flips, out on the opposite flip.",
    direction: "both",
    conditions: [{ kind: "supertrend-flip", length: 10, mult: 3 }],
    rr: 0,
    exitOnOpposite: true,
    stop: { kind: "atr", length: 14, mult: 2 },
  },
];

/** Blocks you can add, with sensible starting numbers. */
export const BLOCKS: { label: string; make: () => Condition }[] = [
  {
    label: "Moving averages cross",
    make: () => ({ kind: "ma-cross", ma: "ema", fast: 20, slow: 50 }),
  },
  {
    label: "Price above a moving average (trend)",
    make: () => ({ kind: "price-vs-ma", ma: "ema", length: 200 }),
  },
  { label: "RSI is low (oversold)", make: () => ({ kind: "rsi-level", length: 14, level: 30 }) },
  { label: "RSI turns back up", make: () => ({ kind: "rsi-cross", length: 14, level: 30 }) },
  {
    label: "MACD crosses its signal",
    make: () => ({ kind: "macd-cross", fast: 12, slow: 26, signal: 9 }),
  },
  { label: "Breakout of recent highs", make: () => ({ kind: "breakout", length: 20 }) },
  { label: "Supertrend flips", make: () => ({ kind: "supertrend-flip", length: 10, mult: 3 }) },
  {
    label: "Price outside Bollinger bands",
    make: () => ({ kind: "bollinger-touch", length: 20, mult: 2 }),
  },
  { label: "Only at certain hours (UTC)", make: () => ({ kind: "hours", from: 7, to: 16 }) },
];
