"use client";
/**
 * How far the price went for and against a student's trade. It reads its own
 * small candles, so the answer stays the same whatever timeframe the chart shows.
 * undefined while loading; null when it can't be known.
 */
import { useEffect, useState } from "react";
import { timeframesFor } from "@/features/journal/components/trade-replay-chart";
import type { ReplayTrade } from "@/features/journal/replay-trade";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { furthest } from "../../shared/results/trade-facts";

type Row = [number, string, string, string, string, string];
type Answer = ReturnType<typeof furthest>;
const MINUTE = 60_000;

export function useFurthest(trade: ReplayTrade | null, now: number): Answer | undefined {
  // A running trade is looked at again every minute.
  const until = trade?.closedAt ?? Math.floor(now / MINUTE) * MINUTE;
  const [found, setFound] = useState<{ trade: ReplayTrade; answer: Answer }>();

  useEffect(() => {
    if (!trade || trade.madeUp || trade.stop === null) return;
    const controller = new AbortController();
    const { api, ms } = timeframesFor(until - trade.openedAt).entry;
    const url = klinesUrl(trade.symbol, api, {
      limit: 1000,
      startTime: trade.openedAt,
      endTime: until,
    });
    fetchKlines<Row>(url, controller.signal)
      .then((rows) => {
        const bars = rows.map(([time, open, high, low, close]) => ({
          time,
          open: Number(open),
          high: Number(high),
          low: Number(low),
          close: Number(close),
          volume: 0,
        }));
        setFound({ trade, answer: furthest(trade, bars, ms, until) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFound({ trade, answer: null });
      });
    return () => controller.abort();
  }, [trade, until]);

  if (!trade || trade.stop === null) return null;
  if (trade.madeUp) {
    const { bars } = trade.madeUp;
    return bars.length > 1 ? furthest(trade, bars, bars[1].time - bars[0].time, until) : null;
  }
  return found?.trade === trade ? found.answer : undefined;
}
