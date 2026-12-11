/**
 * Jaguar's prices for the Vela chart.
 *
 *   our sources (Binance, /api/forex/candles)  ->  this adapter  ->  Vela
 *
 * Vela only ever asks this file for candles, so changing where prices come
 * from never touches the chart. Vela's own exchange providers are NOT used:
 * the markets are Jaguar's fixed list, never names sent by an exchange.
 */
import type { DataProvider } from "@luxalgo/vela";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { priceDecimals } from "@/lib/format";
import { intervalSpec, isForex, marketInfo, MARKETS } from "@/features/market/symbols";
import { mergeBars, toBars, type VelaBar } from "./bars";
import { seedLive, subscribeLive } from "./live-candles";

/** Binance answers at most this many candles per request. */
const PAGE = 1000;
/** Most small candles fetched for one answer (custom timeframes need many). */
const MOST = 20_000;
/** ...and at most this many requests, whatever the source sends back. */
const MOST_PAGES = 20;

type Load = typeof fetchKlines;

/**
 * Our timeframe for the one Vela asks for. Charts ask in our words ("5m"), but
 * Vela's own tools (the magnifier) use its short codes: "5", "60", "D", "15S".
 */
export function specOf(timeframe: string) {
  const code = /^(\d*)([SDWM]?)$/.exec(timeframe);
  if (!code || !timeframe) return intervalSpec(timeframe);
  const n = Number(code[1] || 1);
  if (code[2]) return intervalSpec(`${n}${code[2] === "M" ? "M" : code[2].toLowerCase()}`);
  return intervalSpec(n % 60 ? `${n}m` : `${n / 60}h`);
}

/** Decides between fresh and saved candles for a chart's newest page (saved-candles.ts). */
type Newest = (key: string, fetchBars: () => Promise<VelaBar[]>) => Promise<VelaBar[]>;

export function createJaguarProvider(
  load: Load = fetchKlines,
  newest: Newest = (_, fetchBars) => fetchBars(),
): DataProvider {
  /** The smallest price step, from the latest price: the axis shows the same decimals as Jaguar. */
  async function tick(symbol: string): Promise<{ mintick?: number }> {
    try {
      const rows = await load<unknown>(klinesUrl(symbol, "1h", { limit: 1 }));
      const last = toBars(rows).bars.at(-1);
      return last ? { mintick: 10 ** -priceDecimals(last.close) } : {};
    } catch {
      return {}; // the chart then picks the decimals itself
    }
  }

  /** `need` small candles ending at `to`, a page at a time, going back. */
  async function history(symbol: string, api: string, need: number, to?: number, from?: number) {
    let bars: VelaBar[] = [];
    let endTime = to;
    let complete = false; // reached the first candle there is
    for (let page = 0; page < MOST_PAGES && bars.length < need; page++) {
      const limit = Math.min(PAGE, need - bars.length);
      const rows = await load<unknown>(klinesUrl(symbol, api, { limit, endTime }));
      const got = toBars(rows);
      if (got.dropped)
        console.warn(`[chart] ${symbol} ${api}: ${got.dropped} broken candles left out`);
      const older = bars.length ? got.bars.filter((b) => b.time < bars[0].time) : got.bars;
      bars = [...older, ...bars];
      // Forex sources often send fewer than asked; only an empty reply is the end there.
      if (!older.length || (!isForex(symbol) && Array.isArray(rows) && rows.length < limit)) {
        complete = true;
        break;
      }
      if (from !== undefined && bars[0].time <= from) break;
      endTime = bars[0].time - 1;
    }
    return { bars, complete };
  }

  return {
    listSymbols: async () =>
      MARKETS.map((m) => ({ ticker: m.symbol, description: m.displayName, type: m.kind })),

    async getSymbolInfo(ticker) {
      const m = marketInfo(ticker);
      if (!m) return undefined;
      return {
        ticker,
        description: m.displayName,
        timezone: "Etc/UTC",
        volume: !isForex(ticker),
        ...(m.pip ? { pipsize: m.pip } : {}),
        ...(await tick(ticker)),
      };
    },

    async getBars(ticker, timeframe, range) {
      const spec = specOf(timeframe);
      if (!marketInfo(ticker) || !spec || (spec.cryptoOnly && isForex(ticker))) return [];
      const want = range.limit ?? 500;
      const toNow = range.to === undefined || range.to >= Date.now();
      // Merged candles: one extra, because the oldest may be cut short.
      const need = Math.min(MOST, spec.factor === 1 ? want : (want + 1) * spec.factor);
      const fetchBars = async () => {
        const { bars, complete } = await history(ticker, spec.api, need, range.to, range.from);
        if (toNow) seedLive(ticker, spec, bars);
        if (spec.factor === 1) return bars.slice(-want);
        const merged = mergeBars(bars, spec.ms, spec.months);
        // The oldest merged candle may miss its first part: leave it for the next page.
        return (complete ? merged : merged.slice(1)).slice(-want);
      };
      return toNow && range.from === undefined
        ? newest(`${ticker}|${timeframe}`, fetchBars)
        : fetchBars();
    },

    subscribe(ticker, timeframe, onBar) {
      const spec = specOf(timeframe);
      if (!marketInfo(ticker) || !spec || (spec.cryptoOnly && isForex(ticker))) return () => {};
      return subscribeLive(ticker, spec, onBar);
    },
  };
}
