/**
 * OANDA: where Jaguar's FOREX prices come from (server only).
 *
 * OANDA is a regulated forex broker with a free "practice" (demo) account and
 * a public v20 REST API. Docs: https://developer.oanda.com/rest-live-v20/pricing-ep/
 *
 * We call two endpoints, both with a secret token, so ONLY our server talks to
 * OANDA (`server-only` makes the build fail if the browser ever imports this):
 *
 *   Chart history  GET {REST}/v3/accounts/{accountID}/instruments/{instrument}/candles
 *                  -> getForexCandles()   -> our route /api/forex/candles
 *   Live prices    GET {STREAM}/v3/accounts/{accountID}/pricing/stream?instruments=...
 *                  -> openPriceStream()   -> our route /api/forex/stream
 *                  (newline-separated JSON: a PRICE line up to 4 times a second
 *                  per instrument, and a HEARTBEAT line every 5 seconds)
 *
 * Settings, in .env.local (and in Vercel > Project > Settings > Environment Variables):
 *   OANDA_API_TOKEN   personal access token: oanda.com > My Account > Manage API Access
 *   OANDA_ACCOUNT_ID  your practice account id, e.g. 101-004-1234567-001
 *   OANDA_ENV         "practice" (default, demo account) or "live"
 * See .env.example. Never commit the real values.
 */
import "server-only";
import { TRADE_INTERVALS, type TradeInterval } from "./symbols";

const HOSTS = {
  practice: {
    rest: "https://api-fxpractice.oanda.com",
    stream: "https://stream-fxpractice.oanda.com",
  },
  live: { rest: "https://api-fxtrade.oanda.com", stream: "https://stream-fxtrade.oanda.com" },
} as const;

/** The OANDA settings, or null when forex isn't connected yet (no token / account). */
export function oandaConfig() {
  const token = process.env.OANDA_API_TOKEN;
  const accountId = process.env.OANDA_ACCOUNT_ID;
  if (!token || !accountId) return null;
  const env = process.env.OANDA_ENV === "live" ? "live" : "practice";
  return { token, accountId, ...HOSTS[env] };
}

/** For the server logs only (never shown to traders): what to fix. */
export const NOT_CONNECTED =
  "Forex prices aren't connected: add OANDA_API_TOKEN and OANDA_ACCOUNT_ID to the server settings.";

/**
 * What traders see when forex prices can't load, whatever the reason
 * (settings missing, OANDA down). Friendly, no technical details. Starts with
 * "Forex" so the chart knows to show it as is.
 */
export const FOREX_UNAVAILABLE =
  "Forex prices are taking a short break right now. Crypto markets are open as usual, so check back on forex a little later.";

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  // Times as Unix seconds ("1764720000.000000000") instead of RFC 3339 text.
  "Accept-Datetime-Format": "UNIX",
});

/**
 * Our timeframe -> OANDA "granularity". Timeframes OANDA doesn't have (3m, 3d)
 * are built by merging smaller candles (`merge`). 3M / 6M / 12M arrive as 1M:
 * the chart merges months itself, like it does for crypto.
 */
const GRANULARITY: Record<string, { g: string; merge?: number }> = {
  "1m": { g: "M1" },
  "3m": { g: "M1", merge: 3 },
  "5m": { g: "M5" },
  "15m": { g: "M15" },
  "30m": { g: "M30" },
  "1h": { g: "H1" },
  "2h": { g: "H2" },
  "4h": { g: "H4" },
  "6h": { g: "H6" },
  "12h": { g: "H12" },
  "1d": { g: "D" },
  "3d": { g: "D", merge: 3 },
  "1w": { g: "W" },
  "1M": { g: "M" },
};

/** One candle as the chart already reads Binance's: [openTime ms, open, high, low, close, volume]. */
export type KlineRow = [number, string, string, string, string, string];

type OandaCandle = {
  time: string; // Unix seconds, as text
  volume: number; // tick volume: how many price changes in the candle
  complete: boolean;
  mid: { o: string; h: string; l: string; c: string };
};

/**
 * Chart candles for one instrument, in Binance's row format so the chart code
 * works the same for every market. Mid prices (halfway between bid and ask).
 * `to` / `from` (Unix ms) pick a time window, like Binance's endTime / startTime.
 */
export async function getForexCandles(
  instrument: string,
  interval: TradeInterval,
  opts: { limit: number; from?: number; to?: number },
): Promise<KlineRow[]> {
  const cfg = oandaConfig();
  if (!cfg) throw new Error(NOT_CONNECTED);
  const map = GRANULARITY[interval];
  if (!map) throw new Error(`No forex candles for ${interval}`);
  const merge = map.merge ?? 1;

  const q = new URLSearchParams({
    price: "M",
    granularity: map.g,
    // Daily and weekly candles start at 00:00 UTC on Monday, like the crypto
    // charts (OANDA's default is 17:00 New York time, the forex "day").
    dailyAlignment: "0",
    alignmentTimezone: "UTC",
    weeklyAlignment: "Monday",
  });
  if (opts.from !== undefined) q.set("from", String(opts.from / 1000));
  if (opts.to !== undefined) q.set("to", String(opts.to / 1000));
  // OANDA refuses `count` together with both from and to.
  if (opts.from === undefined || opts.to === undefined)
    q.set("count", String(Math.min(5000, opts.limit * merge)));

  const url = `${cfg.rest}/v3/accounts/${cfg.accountId}/instruments/${instrument}/candles?${q}`;
  const res = await fetch(url, { headers: headers(cfg.token), cache: "no-store" });
  if (!res.ok) throw new Error(`OANDA candles responded ${res.status}`);
  const data = (await res.json()) as { candles: OandaCandle[] };

  const rows: KlineRow[] = data.candles.map((c) => [
    Math.round(Number(c.time) * 1000),
    c.mid.o,
    c.mid.h,
    c.mid.l,
    c.mid.c,
    String(c.volume),
  ]);
  return merge > 1 ? mergeRows(rows, interval) : rows;
}

/** Merge small candles into bigger ones (e.g. three 1-minute candles -> one 3-minute). */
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

/** Today's opening price per instrument (for the "+0.25% today" change). */
export async function getDailyOpens(instruments: string[]): Promise<Record<string, number>> {
  const entries = await Promise.all(
    instruments.map(async (i) => {
      try {
        const [today] = (await getForexCandles(i, "1d", { limit: 1 })).slice(-1);
        return [i, Number(today?.[1])] as const;
      } catch {
        return [i, NaN] as const;
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, o]) => Number.isFinite(o)));
}

/**
 * Open OANDA's live price stream. Returns the raw response body: lines of JSON,
 *   {"type":"PRICE","instrument":"EUR_USD","time":"1764720000.123","bids":[{"price":"1.16012"}],"asks":[{"price":"1.16025"}],...}
 *   {"type":"HEARTBEAT","time":"1764720005.000"}
 */
export async function openPriceStream(instruments: string[], signal: AbortSignal) {
  const cfg = oandaConfig();
  if (!cfg) throw new Error(NOT_CONNECTED);
  const url = `${cfg.stream}/v3/accounts/${cfg.accountId}/pricing/stream?instruments=${instruments.join(",")}`;
  const res = await fetch(url, { headers: headers(cfg.token), signal, cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`OANDA stream responded ${res.status}`);
  return res.body;
}

/** One OANDA price line -> our small message, or null for heartbeats / anything else. */
export function parsePriceLine(
  line: string,
): { s: string; b: number; a: number; t: number } | null {
  try {
    const m = JSON.parse(line) as {
      type?: string;
      instrument?: string;
      time?: string;
      bids?: { price: string }[];
      asks?: { price: string }[];
    };
    if (m.type !== "PRICE" || !m.instrument || !m.bids?.[0] || !m.asks?.[0]) return null;
    return {
      s: m.instrument,
      b: Number(m.bids[0].price),
      a: Number(m.asks[0].price),
      t: Math.round(Number(m.time) * 1000),
    };
  } catch {
    return null;
  }
}
