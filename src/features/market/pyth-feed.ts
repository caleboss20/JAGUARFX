/**
 * Pyth Pro: real forex and metal prices from the firms and exchanges that
 * trade them (20+ price sources per pair, updated several times a second).
 * Server only: the key (PYTH_API_KEY) never reaches the browser.
 *
 *   history  GET /v1/fixed_rate@200ms/history  TradingView-style candles
 *   price    GET /v1/fixed_rate@200ms/price    the price at a moment (now)
 *   symbols  GET /v1/symbols                   names -> numeric ids (no key)
 *
 * Every function returns null / throws when Pyth isn't set up or answers
 * badly, so forex-feed.ts can fall back to its older sources.
 *
 * OFF unless PYTH_API_KEY is set. Pyth Pro is a paid service: a free trial
 * (checked 2026-12-05) covered only EUR/USD, USD/JPY and a few others and
 * expired after a week, so Jaguar runs on Kraken / Binance / Yahoo until a
 * full key is bought. Then add more pairs to FOREX_SYMBOLS (110 USD pairs,
 * including USD/GHS, USD/NGN, USD/KES; plus silver, platinum, palladium).
 */
import "server-only";
import { TRADE_INTERVALS, type TradeInterval } from "./symbols";
import type { KlineRow } from "./forex-feed";

const BASE = "https://pyth.dourolabs.app/v1";
const CHANNEL = "fixed_rate@200ms";
const DAY = 86_400_000;

export const pythOn = () => !!process.env.PYTH_API_KEY;

/** Our instrument ("EUR_USD", "XAU_USD") -> Pyth's symbol ("FX.EUR/USD", "Metal.XAU/USD"). */
export function pythSymbol(instrument: string): string {
  const [a, b] = instrument.split("_");
  return /^X(AU|AG|PT|PD)$/.test(a) ? `Metal.${a}/${b}` : `FX.${a}/${b}`;
}

async function pyth<T>(path: string, auth = true): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: auth ? { Authorization: `Bearer ${process.env.PYTH_API_KEY}` } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Pyth ${res.status}: ${(await res.text()).slice(0, 120)}`);
  return (await res.json()) as T;
}

/** Pyth's candle sizes, and which of ours are merged from a smaller one. */
const RES: Record<string, { r: string; ms: number; merge?: boolean }> = {
  "1m": { r: "1", ms: 60_000 },
  "3m": { r: "1", ms: 60_000, merge: true },
  "5m": { r: "5", ms: 5 * 60_000 },
  "15m": { r: "15", ms: 15 * 60_000 },
  "30m": { r: "30", ms: 30 * 60_000 },
  "1h": { r: "60", ms: 3_600_000 },
  "2h": { r: "120", ms: 7_200_000 },
  "4h": { r: "240", ms: 14_400_000 },
  "6h": { r: "360", ms: 21_600_000 },
  "12h": { r: "720", ms: 43_200_000 },
  "1d": { r: "D", ms: DAY },
  "3d": { r: "D", ms: DAY, merge: true },
  "1w": { r: "W", ms: 7 * DAY },
  "1M": { r: "M", ms: 30 * DAY },
};

type Udf = {
  s: string;
  t?: number[];
  o?: number[];
  h?: number[];
  l?: number[];
  c?: number[];
  v?: number[];
};

/**
 * Candles for one market, newest `limit` inside the window, in Binance's row
 * format. Returns null when Pyth has nothing that far back (the caller then
 * asks its older source), or when Pyth isn't set up.
 */
export async function pythCandles(
  instrument: string,
  interval: TradeInterval,
  opts: { limit: number; from?: number; to?: number },
  merge: (rows: KlineRow[], interval: TradeInterval) => KlineRow[],
): Promise<KlineRow[] | null> {
  if (!pythOn()) return null;
  const size = RES[interval];
  if (!size) return null;
  const ms = TRADE_INTERVALS.find((i) => i.value === interval)?.ms || size.ms;
  const now = Date.now();
  const to = Math.min(opts.to ?? now, now);
  // Weekends have no candles: ask for ~1.5x the time so `limit` candles still arrive.
  const from = opts.from ?? to - Math.min(opts.limit, 1500) * ms * 1.5 - 3 * DAY;
  const q = new URLSearchParams({
    symbol: pythSymbol(instrument),
    resolution: size.r,
    from: String(Math.floor(from / 1000)),
    to: String(Math.ceil(to / 1000)),
  });
  const d = await pyth<Udf>(`/${CHANNEL}/history?${q}`);
  if (d.s !== "ok" || !d.t?.length)
    return opts.from !== undefined || opts.to !== undefined ? null : [];
  const rows: KlineRow[] = d.t.map((t, i) => [
    t * 1000,
    String(d.o![i]),
    String(d.h![i]),
    String(d.l![i]),
    String(d.c![i]),
    String(d.v?.[i] ?? 0),
  ]);
  // Asked for an older window than Pyth keeps: let the older source answer.
  if (opts.from !== undefined && rows[0][0] > opts.from + 7 * DAY) return null;
  const out = size.merge ? merge(rows, interval) : rows;
  const inside = out.filter((r) => r[0] <= to && (opts.from === undefined || r[0] >= opts.from));
  // Like Binance: from a start, the first `limit` candles; up to an end, the last (forex-feed pickWindow).
  return opts.from !== undefined ? inside.slice(0, opts.limit) : inside.slice(-opts.limit);
}

/** Pyth's numeric ids, looked up once per server instance. */
let ids: Promise<Map<string, number>> | null = null;
function idMap() {
  ids ??= pyth<{ pyth_lazer_id: number; symbol: string }[]>("/symbols", false)
    .then((list) => new Map(list.map((x) => [x.symbol, x.pyth_lazer_id])))
    .catch((e) => {
      ids = null;
      throw e;
    });
  return ids;
}

type PythPrice = {
  price_feed_id: number;
  price?: number | null;
  exponent: number;
  publish_time: number;
};

/** The latest mid price of each instrument (missing ones are left out). */
export async function pythLatest(
  instruments: string[],
): Promise<Map<string, { mid: number; at: number }>> {
  const map = await idMap();
  const wanted = instruments.flatMap((s) => {
    const id = map.get(pythSymbol(s));
    return id ? [[s, id] as const] : [];
  });
  const q = new URLSearchParams({ timestamp: String((Date.now() - 1000) * 1000) });
  for (const [, id] of wanted) q.append("ids", String(id));
  const list = await pyth<PythPrice[]>(`/${CHANNEL}/price?${q}`);
  const byId = new Map(list.map((p) => [p.price_feed_id, p]));
  const out = new Map<string, { mid: number; at: number }>();
  for (const [s, id] of wanted) {
    const p = byId.get(id);
    if (p?.price == null) continue;
    out.set(s, { mid: p.price * 10 ** p.exponent, at: Math.floor(p.publish_time / 1000) });
  }
  return out;
}

/** Today's opening prices (00:00 UTC), kept for 10 minutes: one daily candle each. */
let opens: { at: number; day: number; v: Record<string, number> } | null = null;
export async function pythOpens(instruments: string[]): Promise<Record<string, number>> {
  const day = Math.floor(Date.now() / DAY) * DAY;
  if (opens && opens.day === day && Date.now() - opens.at < 10 * 60_000) return opens.v;
  const v: Record<string, number> = {};
  await Promise.all(
    instruments.map(async (s) => {
      try {
        const q = new URLSearchParams({
          symbol: pythSymbol(s),
          resolution: "D",
          from: String(Math.floor((day - 4 * DAY) / 1000)),
          to: String(Math.ceil(Date.now() / 1000)),
        });
        const d = await pyth<Udf>(`/${CHANNEL}/history?${q}`);
        const o = d.o?.at(-1);
        if (o != null) v[s] = o;
      } catch {}
    }),
  );
  opens = { at: Date.now(), day, v };
  return v;
}
