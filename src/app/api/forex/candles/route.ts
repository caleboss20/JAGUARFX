/**
 * GET /api/forex/candles?symbol=EUR_USD&interval=5m&limit=500[&startTime=ms][&endTime=ms]
 *
 * Chart history for a forex market. The browser can't call OANDA itself (the
 * token is secret), so it asks us and we fetch from OANDA on the server
 * (src/features/market/oanda.ts). The answer uses Binance's candle format,
 * [openTime, open, high, low, close, volume], so the chart code is the same
 * for crypto and forex.
 *
 * 503 when OANDA isn't set up yet, 400 for an unknown market or timeframe.
 */
import {
  FOREX_UNAVAILABLE,
  getForexCandles,
  NOT_CONNECTED,
  oandaConfig,
} from "@/features/market/oanda";
import { isForex, TRADE_INTERVALS, type TradeInterval } from "@/features/market/symbols";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const symbol = q.get("symbol") ?? "";
  const interval = q.get("interval") as TradeInterval;
  const limit = Math.min(5000, Math.max(1, Number(q.get("limit")) || 500));
  const num = (k: string) => (q.get(k) ? Number(q.get(k)) : undefined);

  if (!isForex(symbol) || !TRADE_INTERVALS.some((i) => i.value === interval))
    return Response.json({ error: "Unknown market or timeframe" }, { status: 400 });
  if (!oandaConfig()) {
    console.error(`[forex] ${NOT_CONNECTED}`);
    return Response.json({ error: FOREX_UNAVAILABLE }, { status: 503 });
  }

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
