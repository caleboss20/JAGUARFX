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
 *   Part      optional: bank a share of the trade at N x its risk, and (if
 *             you choose) move the stop to the entry for the rest
 *   Size      risk a % of the balance at the stop, like the Trade screen
 *   Spread    optional, on by default: the same spread as the paper account
 *             and the manual backtester (backtest-costs.ts), wider at big news
 *             and the 5pm New York rollover. Candles are mid prices, so a buy
 *             enters at the ask and every exit is checked on the bid
 *   Fees      commission: a % of the trade's size, paid on entry and on exit
 *
 * When one candle leaves doubt about what came first, the cautious guess
 * counts: the stop before the part and the target.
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
import {
  backtestSpread,
  closePrice,
  entryPrice,
  shiftBar,
} from "@/features/backtest/backtest-costs";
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

/** Bank part of a winning trade early. */
export type PartRule = {
  /** How much of the trade to close, in % (1 to 99). */
  sharePct: number;
  /** When: at this many times the risk (1 = the trade is up what it risked). */
  atR: number;
  /** Then move the stop to the entry, so the rest can't turn into a loss (before costs). */
  breakeven: boolean;
};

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
  /** Commission: % of the trade's size paid on entry and again on exit. */
  feePct: number;
  /** Charge the spread, like a real broker. */
  spread?: boolean;
  /** Close part of the trade early. */
  part?: PartRule;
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
  /** Why the last of it closed ("breakeven": the stop, after it moved to the entry). */
  reason: ExitReason | "signal" | "time" | "breakeven";
  fees: number;
  /** What the spread cost in dollars: already inside the prices and `pnl`, shown for information. */
  spreadCost: number;
  /** The part banked early, when that happened. */
  part?: { price: number; size: number; at: number; pnl: number };
  /** Everything together: the part, the rest and all costs. */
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

/** The strategy's part rule when it can work: a real share, before the target. Otherwise none. */
export function partRuleOf(s: Pick<Strategy, "part" | "rr">): PartRule | undefined {
  const p = s.part;
  if (!p || !(p.sharePct > 0 && p.sharePct < 100) || !(p.atR > 0)) return undefined;
  return s.rr > 0 && p.atR >= s.rr ? undefined : p;
}

/** A trade while it runs. */
type OpenTrade = Pick<
  AutoTrade,
  "id" | "side" | "entry" | "stop" | "target" | "size" | "risk" | "openedAt" | "part"
> & {
  /** The candle it opened on. */
  bar: number;
  /** The stop now: the first one, or the entry once the part moved it. */
  stopNow: number;
  /** Where the part closes (undefined: none, or already banked). */
  partAt?: number;
  /** Size still running. */
  left: number;
  /** Result so far before fees, fees so far, and the spread paid so far, in dollars. */
  banked: number;
  fees: number;
  spreadCost: number;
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
  let open: OpenTrade | null = null;
  const fee = (price: number, size: number) =>
    (price * size * quoteToUsd(symbol, price) * s.feePct) / 100;
  /** Half the spread at candle i: what each side of a trade loses to it. */
  const halfAt = (i: number) =>
    s.spread ? backtestSpread(symbol, bars[i].open, bars[i].time).spread / 2 : 0;

  /** Take `size` of the open trade off at `exit`, with its fee and its share of the spread. */
  const takeOff = (o: OpenTrade, exit: number, size: number, i: number, half: number) => {
    const d = o.side === "buy" ? 1 : -1;
    const [gross, exitFee, spread] = atBar(i, () => [
      (exit - o.entry) * d * size * quoteToUsd(symbol, exit),
      fee(exit, size),
      half * size * quoteToUsd(symbol, exit),
    ]);
    o.left -= size;
    o.banked += gross;
    o.fees += exitFee;
    o.spreadCost += spread;
    return gross - exitFee;
  };

  const close = (exit: number, i: number, reason: AutoTrade["reason"], half: number) => {
    if (!open) return;
    const o = open;
    takeOff(o, exit, o.left, i, half);
    const pnl = o.banked - o.fees;
    balance += pnl;
    trades.push({
      id: o.id,
      side: o.side,
      entry: o.entry,
      stop: o.stop,
      target: o.target,
      size: o.size,
      risk: o.risk,
      openedAt: o.openedAt,
      closedAt: bars[i].time * 1000,
      exit,
      reason,
      fees: o.fees,
      spreadCost: o.spreadCost,
      part: o.part,
      pnl,
      r: o.risk > 0 ? pnl / o.risk : 0,
    });
    open = null;
  };

  /** What candle i does to the open trade: stop first, then the part, then the target. */
  const manage = (i: number) => {
    if (!open) return;
    const o = open;
    const half = halfAt(i);
    const d = o.side === "buy" ? 1 : -1;
    const hit = exitOn(
      {
        id: o.id,
        side: o.side,
        entry: o.entry,
        stop: o.stopNow,
        target: o.target,
        size: o.left,
        risk: o.risk,
        openedAt: 0,
      },
      bars[i],
      half,
    );
    if (hit?.reason === "stop") {
      close(hit.exit, i, o.stopNow === o.stop ? "stop" : "breakeven", half);
      return;
    }
    if (o.partAt !== undefined && s.part) {
      // The closing side's prices: the bid for a buy, the ask for a sell.
      const bar = shiftBar(bars[i], -d * half);
      const best = d > 0 ? bar.high : bar.low;
      if ((best - o.partAt) * d >= 0) {
        // Opened past the level: it fills at the open, like a limit order.
        const price = (bar.open - o.partAt) * d > 0 ? bar.open : o.partAt;
        const size = (o.size * s.part.sharePct) / 100;
        const pnl = takeOff(o, price, size, i, half);
        o.part = { price, size, at: bars[i].time * 1000, pnl };
        o.partAt = undefined;
        if (s.part.breakeven) {
          o.stopNow = o.entry;
          // Closed back past the entry: price must have crossed the moved stop on the way.
          if (!hit && (bar.close - o.entry) * d <= 0) {
            close(o.entry, i, "breakeven", half);
            return;
          }
        }
      }
    }
    if (hit) close(hit.exit, i, hit.reason, half);
  };

  for (let i = 0; i < n; i++) {
    // 1. Manage the open trade on candle i (it opened on an earlier candle's next open).
    if (open && i > (open as OpenTrade).bar) {
      manage(i);
      // Closes at the candle's close: the time limit, or the opposite signal.
      const o = open as OpenTrade | null;
      if (o) {
        const atClose = () => closePrice(o.side, bars[i].close, halfAt(i));
        if (s.maxBars > 0 && i - o.bar >= s.maxBars) close(atClose(), i, "time", halfAt(i));
        else if (s.exitOnOpposite && all(o.side === "buy" ? "short" : "long", i))
          close(atClose(), i, "signal", halfAt(i));
      }
    }
    // 2. A signal at candle i's close opens at candle i+1's open.
    if (!open && balance > 0 && i < n - 1) {
      const wantLong = s.direction !== "short" && all("long", i);
      const wantShort = s.direction !== "long" && all("short", i);
      const side: Side | null = wantLong ? "buy" : wantShort ? "sell" : null;
      if (side) {
        const half = halfAt(i + 1);
        const entry = entryPrice(side, bars[i + 1].open, half);
        const stop = stopFor(s, side, entry, bars, i, atrs);
        const d = side === "buy" ? 1 : -1;
        if (stop !== null && (entry - stop) * d > 0) {
          const risk = (balance * s.riskPct) / 100;
          const size = atBar(i + 1, () => sizeFor(symbol, risk, entry, stop));
          if (size > 0) {
            const part = partRuleOf(s);
            open = {
              id: `a${i}`,
              side,
              entry,
              stop,
              stopNow: stop,
              target: s.rr > 0 ? targetFor(side, entry, stop, s.rr) : undefined,
              partAt: part && targetFor(side, entry, stop, part.atR),
              size,
              left: size,
              risk,
              openedAt: bars[i + 1].time * 1000,
              bar: i + 1,
              banked: 0,
              fees: atBar(i + 1, () => fee(entry, size)),
              spreadCost: atBar(i + 1, () => half * size * quoteToUsd(symbol, entry)),
            };
            // The entry candle itself can already hit the stop, the part or the target.
            manage(i + 1);
          }
        }
      }
    }
  }
  // Still open at the end: closed at the last candle's close, so every trade counts.
  const last = open as OpenTrade | null;
  if (last) {
    const half = halfAt(n - 1);
    close(closePrice(last.side, bars[n - 1].close, half), n - 1, "time", half);
  }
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
  // On by default: a result without the spread looks better than it would be.
  spread: true,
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
