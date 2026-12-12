"use client";

/**
 * The helper market's history for a cross-pair backtest.
 *
 * A GBP/JPY backtest pays in yen; each trade becomes dollars with USD/JPY at
 * that candle's time (symbols.ts quoteToUsd, cross-rates.ts). This hook keeps
 * the helper's candles loaded over the same span as the backtest's candles,
 * page by page as the replay moves forward. Until they cover a moment, the
 * session waits there: dollar amounts are never guessed. For other markets it
 * does nothing.
 */
import { useEffect, useMemo, useState } from "react";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { helperOf, type TradeInterval } from "@/features/market/symbols";
import type { MidCandle } from "@/features/trade/catch-up";
import { coversAt, type CandlesBySymbol } from "@/features/trade/cross-rates";

/** One provider page; the same size the backtest pages its own candles in. */
const PAGE = 1000;

type Row = [number, string, string, string, string, ...unknown[]];
const toCandle = (r: Row): MidCandle => ({
  time: r[0],
  open: +r[1],
  high: +r[2],
  low: +r[3],
  close: +r[4],
});

export type HelperBars = {
  /** For cross-rates.ts ratesAt (empty for markets that need no helper). */
  prices: CandlesBySymbol;
  /** Can a candle at this time (UNIX seconds) be priced in dollars? Always true without a helper. */
  covers: (timeSec: number) => boolean;
  /** The helper's history couldn't load. */
  failed: boolean;
};

export function useHelperBars(
  symbol: string,
  interval: TradeInterval,
  barMs: number,
  /** The backtest's loaded span, UNIX seconds (first and last candle), or undefined while loading. */
  span: { from: number; to: number } | undefined,
): HelperBars {
  const via = helperOf(symbol);
  const [loaded, setLoaded] = useState<{ key: string; candles: MidCandle[] }>({
    key: "",
    candles: [],
  });
  const [failedKey, setFailedKey] = useState("");
  const key = `${via}|${interval}`;
  const candles = useMemo(() => (loaded.key === key ? loaded.candles : []), [loaded, key]);
  const from = span?.from;
  const to = span?.to;

  useEffect(() => {
    if (!via || from === undefined || to === undefined) return;
    const have = loaded.key === key ? loaded.candles : [];
    const first = have[0]?.time;
    const last = have[have.length - 1]?.time;
    // Already covers the span (a new start before the first candle loads it again).
    if (first !== undefined && first <= from * 1000 && last! + barMs >= to * 1000) return;
    const start = first !== undefined && first <= from * 1000 ? last! + 1 : from * 1000 - barMs;
    const ac = new AbortController();
    fetchKlines<Row>(klinesUrl(via, interval, { limit: PAGE, startTime: start }), ac.signal)
      .then((rows) => {
        const more = rows.map(toCandle).filter((c) => c.close > 0);
        if (!more.length) {
          setFailedKey(key);
          return;
        }
        setLoaded((prev) => {
          const base =
            prev.key === key && start > (prev.candles[0]?.time ?? Infinity) ? prev.candles : [];
          const seen = new Set(base.map((c) => c.time));
          const fresh = more.filter((c) => !seen.has(c.time));
          // Nothing new (the provider's newest candle): keep the same list, so this doesn't load again.
          if (!fresh.length && base === prev.candles && prev.key === key) return prev;
          const list = [...base, ...fresh].sort((a, b) => a.time - b.time);
          return { key, candles: list };
        });
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailedKey(key);
      });
    return () => ac.abort();
  }, [via, interval, key, barMs, from, to, loaded]);

  return useMemo<HelperBars>(
    () => ({
      prices: new Map(via ? [[via, { candles }]] : []),
      covers: (sec) => !via || coversAt(candles, sec * 1000, barMs),
      failed: !!via && failedKey === key && !candles.length,
    }),
    [via, candles, barMs, failedKey, key],
  );
}
