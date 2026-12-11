/**
 * Charts of past candles we already have: backtests, Hunt moments and journal
 * replays. Instead of asking a price source, Vela asks this, which hands over
 * only the candles that may be seen yet and then adds them one at a time. What
 * comes next is never given to the chart, so nothing on it can peek ahead.
 */
import type { MarketDataFeed } from "@luxalgo/vela";
import { priceDecimals } from "@/lib/format";
import type { VelaBar } from "./bars";

export class GivenBars {
  private bars: VelaBar[] = [];
  /** How many of them Vela has been given. */
  private sent = 0;
  private listener: ((bar: VelaBar) => void) | null = null;
  private waiting: (() => void)[] = [];
  private filled = false;

  constructor(private readonly symbol: string) {}

  /** Start over with these candles (the chart then has to reload). */
  set(bars: readonly VelaBar[]) {
    this.bars = [...bars];
    this.sent = 0;
    this.listener = null;
    this.filled = true;
    for (const go of this.waiting.splice(0)) go();
  }

  /** The next candle, or the newest one again with its latest prices. */
  add(bar: VelaBar) {
    const last = this.bars.at(-1);
    if (last && bar.time < last.time) return;
    if (last?.time === bar.time) this.bars[this.bars.length - 1] = bar;
    else this.bars.push(bar);
    this.flush();
  }

  private flush() {
    if (!this.listener || !this.sent) return; // still loading: they go out when it listens
    for (const bar of this.bars.slice(this.sent - 1)) this.listener({ ...bar });
    this.sent = this.bars.length;
  }

  readonly feed: MarketDataFeed = {
    load: async ({ symbol }) => {
      // An indicator comparing with another market gets nothing: we only have this one.
      if (symbol !== this.symbol) return [];
      if (!this.filled) await new Promise<void>((go) => this.waiting.push(go));
      this.sent = this.bars.length;
      return this.bars.map((b) => ({ ...b }));
    },
    subscribe: ({ symbol }, onBar) => {
      if (symbol !== this.symbol) return () => {};
      this.listener = onBar;
      this.flush();
      return () => {
        if (this.listener === onBar) this.listener = null;
      };
    },
    symbolInfo: () => {
      const last = this.bars.at(-1);
      return {
        ticker: this.symbol,
        timezone: "Etc/UTC",
        ...(last ? { mintick: 10 ** -priceDecimals(last.close) } : {}),
      };
    },
  };
}

/** What a chart of given candles is showing now. */
export type Revealed = { key: string; bars: readonly VelaBar[]; shown: number };

const same = (a: VelaBar, b: VelaBar) =>
  a.open === b.open &&
  a.high === b.high &&
  a.low === b.low &&
  a.close === b.close &&
  a.volume === b.volume;

/**
 * Getting from what's on the chart to the first `shown` of `bars`: the candles
 * to add (the newest one grew, or one more is revealed), or null to start over.
 * `key` names the market and timeframe.
 */
export function nextBars(
  now: Revealed | null,
  key: string,
  bars: readonly VelaBar[],
  shown: number,
): VelaBar[] | null {
  if (!now || now.key !== key || now.shown < 1) return null;
  if (shown !== now.shown && shown !== now.shown + 1) return null;
  const at = now.shown - 1;
  if (bars[0]?.time !== now.bars[0]?.time || bars[at]?.time !== now.bars[at]?.time) return null;
  const out: VelaBar[] = [];
  if (bars !== now.bars && !same(bars[at], now.bars[at])) out.push(bars[at]);
  if (shown > now.shown) out.push(bars[shown - 1]);
  return out;
}
