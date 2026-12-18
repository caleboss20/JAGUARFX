"use client";
/**
 * The chart of a chart assignment. It opens on what students see first, then
 * plays the rest candle by candle; with a student's trade it opens on the
 * whole story, their entry, stop and target drawn.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChartGuard } from "@/features/charting/chart-guard";
import { readPalette } from "@/features/charting/chart-palette";
import { useGivenChart } from "@/features/charting/use-given-chart";
import {
  chartBars,
  entryOf,
  type ChartMoment,
  type ChartTrade,
} from "../../shared/rules/chart-task";

const PLAY_MS = 350;
/** Candles in view to the left of the moment, and empty room to its right. */
const VIEW = { before: 70, after: 30, end: 4 };

type Props = { chart: ChartMoment; symbol: string; trade?: ChartTrade | null; whole?: boolean };

/** In a guard: if the chart breaks, the answers beside it stay. */
export function TaskChart(props: Props) {
  return (
    <ChartGuard>
      <Chart {...props} />
    </ChartGuard>
  );
}

function Chart({
  chart,
  symbol,
  trade = null,
  /** Open with every candle showing. */
  whole = false,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const bars = useMemo(() => chartBars(chart), [chart]);
  const [shown, setShown] = useState(whole ? bars.length : chart.shown);
  const [playing, setPlaying] = useState(false);
  const { engine, status } = useGivenChart(boxRef, {
    symbol,
    interval: chart.interval,
    bars,
    shown,
    view: (_, first) =>
      first
        ? {
            from: chart.shown - VIEW.before,
            // A finished trade shows to its end; otherwise leave room for what comes next.
            to: whole ? bars.length + VIEW.end : chart.shown + VIEW.after,
          }
        : null,
  });

  useEffect(() => {
    const el = boxRef.current;
    if (!engine || !el || !trade) return;
    const p = readPalette(el);
    const isBuy = trade.side === "buy";
    engine.setMarkers([
      {
        time: chart.candles[trade.entryAt][0],
        position: isBuy ? "belowBar" : "aboveBar",
        shape: isBuy ? "arrowUp" : "arrowDown",
        color: p.brand,
        text: isBuy ? "Bought" : "Sold",
      },
    ]);
    const line = (price: number, title: string, color: string) =>
      engine.candles.createPriceLine({ price, title, color, dashed: false });
    const lines = [
      line(entryOf(chart, trade), "Entry", p.muted),
      line(trade.stop, "Stop", p.loss),
      ...(trade.target === null ? [] : [line(trade.target, "Target", p.profit)]),
    ];
    return () => {
      engine.setMarkers([]);
      lines.forEach((l) => engine.candles.removePriceLine(l));
    };
  }, [engine, chart, trade]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setShown((n) => {
        if (n + 1 >= bars.length) setPlaying(false);
        return Math.min(n + 1, bars.length);
      });
    }, PLAY_MS);
    return () => window.clearInterval(id);
  }, [playing, bars]);

  const atEnd = shown >= bars.length;
  const left = bars.length - shown;
  return (
    <div>
      <div className="border-border relative h-[340px] overflow-hidden rounded-xl border">
        <div ref={boxRef} className="absolute inset-0" />
        {status !== "ready" && (
          <div className="bg-surface text-muted absolute inset-0 grid place-items-center text-[13px]">
            {status === "error"
              ? "The chart couldn't load. Reload the page to try again."
              : "Loading the chart..."}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!atEnd && (
          <>
            <Button type="button" variant="secondary" onClick={() => setPlaying((on) => !on)}>
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShown((n) => Math.min(n + 1, bars.length))}
            >
              Next candle
            </Button>
            <Button type="button" variant="ghost" onClick={() => setShown(bars.length)}>
              Show them all
            </Button>
          </>
        )}
        {shown > chart.shown && (
          <Button
            type="button"
            variant={atEnd ? "secondary" : "ghost"}
            onClick={() => {
              setPlaying(false);
              setShown(chart.shown);
            }}
          >
            {atEnd ? "Play it from the start" : "Start again"}
          </Button>
        )}
        <span className="text-muted tabular ml-auto text-[12.5px]">
          {atEnd ? "All candles shown" : `${left} ${left === 1 ? "candle" : "candles"} to come`}
        </span>
      </div>
    </div>
  );
}
