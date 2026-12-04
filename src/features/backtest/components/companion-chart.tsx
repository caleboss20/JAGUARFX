"use client";

/**
 * The second chart of a backtest: the same market on another timeframe,
 * locked to the same replay moment. Traders read the big picture on a higher
 * timeframe (say 4h) while they time entries on a lower one (say 15m).
 *
 * It only shows what had happened by the replay moment. On a higher timeframe
 * the candle that is still forming is built from the candles already revealed
 * on the main chart, so it grows as you replay, just like it did live.
 */
import { useEffect, useMemo, useState } from "react";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { TRADE_INTERVALS, type TradeInterval } from "@/features/market/symbols";
import {
  TradeChart,
  type BacktestBar,
  type ChartLine,
  type ChartMarker,
} from "@/features/trade/components/trade-chart";

type Row = [number, string, string, string, string, string, ...unknown[]];
const toBar = (r: Row): BacktestBar => ({
  time: Math.floor(r[0] / 1000),
  open: +r[1],
  high: +r[2],
  low: +r[3],
  close: +r[4],
  volume: +r[5],
});
const tfSeconds = (interval: string) =>
  (TRADE_INTERVALS.find((i) => i.value === interval)?.ms ?? 0) / 1000;

export function CompanionChart({
  symbol,
  displayName,
  interval,
  onIntervalChange,
  until,
  revealed,
  lines,
  markers,
}: {
  symbol: string;
  displayName: string;
  interval: TradeInterval;
  onIntervalChange: (i: TradeInterval) => void;
  /** Replay moment (UNIX seconds): everything before it is revealed. */
  until: number;
  /** The main chart's revealed candles, to build this chart's forming candle. */
  revealed: BacktestBar[];
  lines: ChartLine[];
  markers: ChartMarker[];
}) {
  const tf = tfSeconds(interval);
  const [loaded, setLoaded] = useState<{ key: string; bars: BacktestBar[]; to: number } | null>(
    null,
  );
  const key = `${symbol}|${interval}`;
  // Reload when the timeframe changes, or when the replay runs past what's loaded.
  const stale = !loaded || loaded.key !== key || until > loaded.to;

  useEffect(() => {
    if (!stale || !tf) return;
    const ac = new AbortController();
    const at = until * 1000;
    Promise.all([
      fetchKlines<Row>(klinesUrl(symbol, interval, { limit: 300, endTime: at - 1 }), ac.signal),
      fetchKlines<Row>(
        klinesUrl(symbol, interval, { limit: 500, startTime: at - tf * 1000 }),
        ac.signal,
      ),
    ])
      .then(([before, after]) => {
        const seen = new Set<number>();
        const bars = [...before, ...after]
          .map(toBar)
          .filter((b) => (seen.has(b.time) ? false : (seen.add(b.time), true)))
          .sort((a, b) => a.time - b.time);
        const last = bars[bars.length - 1];
        setLoaded({ key, bars, to: last ? last.time + tf : Infinity });
      })
      .catch(() => {
        if (!ac.signal.aborted) setLoaded({ key, bars: [], to: Infinity });
      });
    return () => ac.abort();
    // `until` is read when a reload is due; it isn't a reason to reload by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, key, tf]);

  const data = useMemo(() => {
    if (!loaded || loaded.key !== key) return [];
    const closed = loaded.bars.filter((b) => b.time + tf <= until);
    // The candle still forming at the replay moment, built from what's revealed.
    const open = loaded.bars.find((b) => b.time < until && b.time + tf > until);
    if (!open) return closed;
    const inside = revealed.filter((b) => b.time >= open.time && b.time < until);
    if (!inside.length) return closed;
    const forming: BacktestBar = {
      time: open.time,
      open: inside[0].open,
      high: Math.max(...inside.map((b) => b.high)),
      low: Math.min(...inside.map((b) => b.low)),
      close: inside[inside.length - 1].close,
      volume: inside.reduce((s, b) => s + (b.volume ?? 0), 0),
    };
    return [...closed, forming];
  }, [loaded, key, tf, until, revealed]);

  return (
    <TradeChart
      symbol={symbol}
      displayName={displayName}
      interval={interval}
      onIntervalChange={(i) => tfSeconds(i) && onIntervalChange(i)}
      backtest={{ bars: data, shown: data.length }}
      lines={lines.map((l) => ({ ...l, onMove: undefined }))}
      markers={markers}
      compact
      showLegend
    />
  );
}
