/**
 * Yahoo Finance: where Jaguar's FOREX prices come from (server only).
 *
 * No account or key needed. We use Yahoo's public chart endpoint, the same one
 * the News page uses for stocks and commodities:
 *
 *   GET https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?interval=5m&period1=..&period2=..
 *
 * It answers with candles (timestamps + open/high/low/close) and, in `meta`,
 * the latest price. Yahoo has no live stream, so the browser asks our
 * /api/forex/prices route every few seconds; that answer is cached for a
 * couple of seconds so every visitor shares the same few Yahoo requests.
 *
 * Yahoo only quotes one price per pair (no bid / ask), so we add each pair's
 * typical spread around it (spreadPips in symbols.ts), like a broker would.
 *
 * Gold (XAU/USD) comes from Binance instead: Yahoo's gold is a futures price
 * about 10 minutes late, while Binance's PAXG (a token backed 1:1 by real
 * gold) trades live, within a few dollars of spot gold, with full history.
 *
 * Note: Yahoo's feed is unofficial and free. Fine for a free learning app;
 * a paid, licensed feed would be needed if Jaguar ever charged money.
 */
import "server-only";
import { FOREX_SYMBOLS, TRADE_INTERVALS, type TradeInterval } from "./symbols";

/** What traders see when forex prices can't load. Starts with "Forex" so the chart shows it as is. */
export const FOREX_UNAVAILABLE =
  "Forex prices are taking a short break right now. Crypto markets are open as usual, so check back on forex a little later.";

/** One candle as the chart already reads Binance's: [openTime ms, open, high, low, close, volume]. */
export type KlineRow = [number, string, string, string, string, string];

const HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
const DAY = 86_400_000;

/** "EUR_USD" -> "EURUSD=X". */
export function yahooSymbol(instrument: string): string {
  return instrument.replace("_", "") + "=X";
}

/** Binance's public market-data host (no key), and the gold token we use for XAU/USD. */
const BINANCE_DATA = "https://data-api.binance.vision/api/v3";
const GOLD = "PAXGUSDT";

async function binance<T>(path: string): Promise<T> {
  const res = await fetch(`${BINANCE_DATA}${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Binance responded ${res.status}`);
  return (await res.json()) as T;
}

async function goldCandles(
  interval: TradeInterval,
  opts: { limit: number; from?: number; to?: number },
): Promise<KlineRow[]> {
  const q = new URLSearchParams({
    symbol: GOLD,
    interval,
    limit: String(Math.min(1000, opts.limit)),
  });
  if (opts.from !== undefined) q.set("startTime", String(opts.from));
  if (opts.to !== undefined) q.set("endTime", String(opts.to));
  const rows = await binance<(string | number)[][]>(`/klines?${q}`);
  return rows.map(
    ([t, o, h, l, c, v]) =>
      [Number(t), String(o), String(h), String(l), String(c), String(v)] as KlineRow,
  );
}

async function goldLatest() {
  const [ticker, day] = await Promise.all([
    binance<{ price: string }>(`/ticker/price?symbol=${GOLD}`),
    binance<(string | number)[][]>(`/klines?symbol=${GOLD}&interval=1d&limit=1`),
  ]);
  const mid = Number(ticker.price);
  if (!Number.isFinite(mid)) throw new Error("No gold price");
  return { s: "XAU_USD", ...withSpread("XAU_USD", mid), t: Date.now(), open: Number(day[0]?.[1]) };
}

/**
 * Our timeframe -> Yahoo's candle size, plus how many to merge (Yahoo has no
 * 3m, 2h, 4h...) and how far back Yahoo keeps that size.
 */
const SIZES: Record<string, { i: string; merge?: number; keep: number }> = {
  "1m": { i: "1m", keep: 7 * DAY },
  "3m": { i: "1m", merge: 3, keep: 7 * DAY },
  "5m": { i: "5m", keep: 59 * DAY },
  "15m": { i: "15m", keep: 59 * DAY },
  "30m": { i: "30m", keep: 59 * DAY },
  "1h": { i: "60m", keep: 729 * DAY },
  "2h": { i: "60m", merge: 2, keep: 729 * DAY },
  "4h": { i: "60m", merge: 4, keep: 729 * DAY },
  "6h": { i: "60m", merge: 6, keep: 729 * DAY },
  "12h": { i: "60m", merge: 12, keep: 729 * DAY },
  "1d": { i: "1d", keep: 40 * 365 * DAY },
  "3d": { i: "1d", merge: 3, keep: 40 * 365 * DAY },
  "1w": { i: "1wk", keep: 40 * 365 * DAY },
  "1M": { i: "1mo", keep: 40 * 365 * DAY },
};

type YahooChart = {
  chart: {
    result?: {
      meta: { regularMarketPrice?: number; regularMarketTime?: number };
      timestamp?: number[];
      indicators: {
        quote: {
          open: (number | null)[];
          high: (number | null)[];
          low: (number | null)[];
          close: (number | null)[];
          volume?: (number | null)[];
        }[];
      };
    }[];
    error?: { description?: string } | null;
  };
};

async function yahooChart(symbol: string, q: URLSearchParams): Promise<YahooChart> {
  let last: unknown;
  for (const host of HOSTS) {
    try {
      const res = await fetch(`${host}/v8/finance/chart/${encodeURIComponent(symbol)}?${q}`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Yahoo responded ${res.status}`);
      return (await res.json()) as YahooChart;
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

/**
 * Chart candles for one pair, in Binance's row format so the chart code works
 * the same for every market. `to` / `from` (Unix ms) pick a time window, like
 * Binance's endTime / startTime; asking further back than Yahoo keeps gives
 * an empty list (the chart then simply stops loading older candles).
 */
export async function getForexCandles(
  instrument: string,
  interval: TradeInterval,
  opts: { limit: number; from?: number; to?: number },
): Promise<KlineRow[]> {
  if (instrument === "XAU_USD") return goldCandles(interval, opts);
  const size = SIZES[interval];
  if (!size) throw new Error(`No forex candles for ${interval}`);
  const ms = TRADE_INTERVALS.find((i) => i.value === interval)?.ms || DAY * 30;
  const now = Date.now();
  const to = Math.min(opts.to ?? now, now);
  // Weekends have no candles: ask for ~1.5x the time so `limit` candles still arrive.
  let from = opts.from ?? to - opts.limit * ms * 1.5 - 3 * DAY;
  const oldest = now - size.keep;
  if (to <= oldest) return [];
  from = Math.max(from, oldest);

  const q = new URLSearchParams({
    interval: size.i,
    period1: String(Math.floor(from / 1000)),
    period2: String(Math.ceil(to / 1000)),
    includePrePost: "false",
  });
  const data = await yahooChart(yahooSymbol(instrument), q);
  const result = data.chart.result?.[0];
  if (!result) throw new Error(data.chart.error?.description ?? "No forex data");
  const t = result.timestamp ?? [];
  const quote = result.indicators.quote[0];
  const rows: KlineRow[] = [];
  for (let i = 0; i < t.length; i++) {
    const [o, h, l, c] = [quote.open[i], quote.high[i], quote.low[i], quote.close[i]];
    if (o == null || h == null || l == null || c == null) continue; // a gap in Yahoo's data
    const r = (v: number) => String(round(instrument, v));
    rows.push([t[i] * 1000, r(o), r(h), r(l), r(c), String(quote.volume?.[i] ?? 0)]);
  }
  // Always lined up on candle starts: Yahoo stamps the newest candle with "now".
  const merged = mergeRows(chainOpens(rows), interval);
  // Only the candles inside the window asked for, newest `limit` of them.
  const inside = merged.filter((r) => r[0] <= to && (opts.from === undefined || r[0] >= opts.from));
  return inside.slice(-opts.limit);
}

/**
 * Yahoo's forex candles are price snapshots: a 1-minute candle's open, high,
 * low and close are often all the same number, so the chart would show flat
 * dashes. Forex trades round the clock, so each candle really starts where
 * the last one ended: open = previous close, and high / low stretch to cover
 * both. This gives every candle its real body, the way brokers draw them.
 */
export function chainOpens(rows: KlineRow[]): KlineRow[] {
  return rows.map((row, i) => {
    if (i === 0) return row;
    const [t, , h, l, c, v] = row;
    const o = rows[i - 1][4];
    const high = String(Math.max(Number(h), Number(o), Number(c)));
    const low = String(Math.min(Number(l), Number(o), Number(c)));
    return [t, o, high, low, c, v];
  });
}

/** Merge small candles into bigger ones (e.g. four 1-hour candles -> one 4-hour). */
export function mergeRows(rows: KlineRow[], interval: TradeInterval): KlineRow[] {
  const ms = TRADE_INTERVALS.find((i) => i.value === interval)?.ms ?? 0;
  if (!ms) return rows;
  const out: KlineRow[] = [];
  for (const [t, o, h, l, c, v] of rows) {
    const start = Math.floor(t / ms) * ms;
    const last = out.at(-1);
    if (last && last[0] === start) {
      last[2] = String(Math.max(Number(last[2]), Number(h)));
      last[3] = String(Math.min(Number(last[3]), Number(l)));
      last[4] = c;
      last[5] = String(Number(last[5]) + Number(v));
    } else out.push([start, o, h, l, c, v]);
  }
  return out;
}

export type ForexPrice = { s: string; b: number; a: number; t: number };
export type ForexPrices = { prices: ForexPrice[]; opens: Record<string, number> };

/**
 * Yahoo's numbers carry float noise (1.0818997621536255): round to a tenth of
 * a pip, the precision brokers quote (EUR/USD 1.08190, gold 3741.70).
 */
export function round(instrument: string, v: number): number {
  const pip = FOREX_SYMBOLS.find((s) => s.symbol === instrument)?.pip ?? 0.0001;
  const digits = Math.max(0, Math.round(-Math.log10(pip)) + 1);
  return Number(v.toFixed(digits));
}

/** Bid / ask around Yahoo's single price, using the pair's typical spread. */
export function withSpread(instrument: string, mid: number): { b: number; a: number } {
  const info = FOREX_SYMBOLS.find((s) => s.symbol === instrument);
  const half = ((info?.spreadPips ?? 1) * (info?.pip ?? 0.0001)) / 2;
  return { b: round(instrument, mid - half), a: round(instrument, mid + half) };
}

/** The latest price of one pair, and today's opening price (00:00 UTC) for the % change. */
async function latest(instrument: string) {
  if (instrument === "XAU_USD") return goldLatest();
  const data = await yahooChart(
    yahooSymbol(instrument),
    new URLSearchParams({ interval: "1m", range: "1d" }),
  );
  const result = data.chart.result?.[0];
  const price = result?.meta.regularMarketPrice;
  if (!result || !price) throw new Error(`No price for ${instrument}`);
  const quote = result.indicators.quote[0];
  // The last real 1-minute close is fresher than meta's price on some pairs.
  let close = price;
  let at = (result.meta.regularMarketTime ?? Date.now() / 1000) * 1000;
  const t = result.timestamp ?? [];
  for (let i = t.length - 1; i >= 0; i--) {
    const c = quote.close[i];
    if (c != null) {
      if (t[i] * 1000 >= at - 60_000) {
        close = c;
        at = Math.max(at, t[i] * 1000);
      }
      break;
    }
  }
  const first = quote.open.find((o) => o != null);
  const open = first == null ? undefined : round(instrument, first);
  return { s: instrument, ...withSpread(instrument, close), t: at, open };
}

/** Latest prices for every forex market Jaguar offers (pairs that fail are left out). */
export async function getForexPrices(): Promise<ForexPrices> {
  const results = await Promise.allSettled(FOREX_SYMBOLS.map((m) => latest(m.symbol)));
  const prices: ForexPrice[] = [];
  const opens: Record<string, number> = {};
  for (const [i, r] of results.entries()) {
    if (r.status !== "fulfilled") {
      console.error(`[forex] price ${FOREX_SYMBOLS[i].symbol}:`, r.reason);
      continue;
    }
    const { open, ...price } = r.value;
    prices.push(price);
    if (open !== undefined) opens[price.s] = open;
  }
  if (!prices.length) throw new Error("No forex prices from Yahoo");
  return { prices, opens };
}
