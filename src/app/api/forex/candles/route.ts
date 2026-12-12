/**
 * GET /api/forex/candles?symbol=EUR_USD&interval=5m&limit=500[&startTime=ms][&endTime=ms]
 *
 * Chart history for a forex market, fetched on our server from Yahoo Finance
 * (gold from Binance's PAXG; see src/features/market/forex-feed.ts). The
 * answer uses Binance's candle format, [openTime, open, high, low, close,
 * volume], so the chart code is the same for crypto and forex.
 *
 * 400 for an unknown market or timeframe, 502 (with a friendly message) when
 * the prices can't be reached.
 */
import { FOREX_UNAVAILABLE, getForexCandles } from "@/features/market/forex-feed";
import { isForex, TRADE_INTERVALS, type TradeInterval } from "@/features/market/symbols";
import { createRateLimit } from "@/lib/rate-limit";
import { overLimit } from "@/features/security/security-events";

/** A busy backtest loads a few pages a minute; 120 a minute leaves room and stops floods. */
const allow = createRateLimit(120, 60_000);

export async function GET(request: Request) {
  const limited = overLimit(request, allow, "forex/candles", 60);
  if (limited) return limited;
  const q = new URL(request.url).searchParams;
  const symbol = q.get("symbol") ?? "";
  const interval = q.get("interval") as TradeInterval;
  const limit = Math.min(5000, Math.max(1, Number(q.get("limit")) || 500));
  const num = (k: string) => (q.get(k) ? Number(q.get(k)) : undefined);

  if (
    !isForex(symbol) ||
    !TRADE_INTERVALS.some((i) => i.value === interval && i.group !== "Seconds")
  )
    return Response.json({ error: "Unknown market or timeframe" }, { status: 400 });

  try {
    const rows = await getForexCandles(symbol, interval, {
      limit,
      from: num("startTime"),
      to: num("endTime"),
    });
    return Response.json(rows);
  } catch (error) {
    console.error(`[forex] candles ${symbol} ${interval}:`, error);
    return Response.json({ error: FOREX_UNAVAILABLE }, { status: 502 });
  }
}
