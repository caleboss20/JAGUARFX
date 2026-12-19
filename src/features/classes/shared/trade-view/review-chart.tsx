"use client";
/**
 * A student's trade on Jaguar's own chart, the one trades are placed on: every
 * timeframe, the drawing tools, the indicators and the zoom, with the trade's
 * entry, stop, target and exit on it. Below the chart, a slim bar replays it.
 *
 * Nothing can be ordered or moved from here: the chart gets past candles and no
 * order tools. What the mentor draws is kept under this one trade, apart from the
 * drawings on their own charts (`drawingsFor`).
 */
import { Pause, Play, RotateCcw, SkipForward, StepBack, StepForward } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { timeframesFor } from "@/features/journal/replay-timeframes";
import type { ReplayTrade } from "@/features/journal/replay-trade";
import {
  useTradeCandles,
  type Phase,
  type TradeCandles,
} from "@/features/journal/use-trade-candles";
import { intervalSpec } from "@/features/market/symbols";
import {
  TradeChart,
  type ChartLine,
  type ChartMarker,
} from "@/features/trade/components/trade-chart";
import { cn } from "@/lib/utils";
import type { PinBoard } from "@/features/trade/components/pin-layer";
import { candleOf } from "@/features/charting/chart-pins";
import { marketName } from "../rules/class-rules";
import { BARS_BEFORE, timeframeFor } from "./reply-pins";

/** Candles before the last one that are in view when it opens... */
const IN_VIEW = 80;
/** ...more when the entry is further back, with this many before it... */
const BEFORE_ENTRY = 30;
/** ...unless that would squeeze in more candles than anyone can read. */
const MOST_IN_VIEW = 260;
/** Empty room to the right of the last candle, in candles. */
const RIGHT_SPACE = 14;
/** Candles on each side of a pin that is further back than the trade. */
const ROUND_A_PIN = 45;
/** Candles for each step of the replay clock: normal, then quicker. */
const SPEEDS = [1, 2, 5];

const PHASES: Record<Phase, string> = {
  loading: "",
  before: "Before their entry",
  open: "Trade open",
  now: "Happening now",
  after: "After their exit",
};

export function ReviewChart({
  tradeId,
  trade,
  drawingsFor,
  startsOn,
  onTimeframe,
  candlesAfter,
  lines: ownLines,
  showsTrade = true,
  pins,
  toolbarStart,
  toolbarEnd,
}: {
  tradeId: string;
  /** Keep the same object between renders: a new one loads its candles again. */
  trade: ReplayTrade;
  /** Where its drawings are kept. Left out: the mentor's own, under this trade. */
  drawingsFor?: string;
  /** The timeframe it opens on. Left out: the one where this trade reads best. */
  startsOn?: string;
  onTimeframe?: (interval: string) => void;
  /** More candles after the exit than usual. */
  candlesAfter?: number;
  /** Other levels than the trade's own (a corrected version). */
  lines?: ChartLine[];
  /** Off: its entry, exit and shading aren't drawn. */
  showsTrade?: boolean;
  /** The mentor's words on exact spots (use-reply-pins.ts). */
  pins?: PinBoard;
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
}) {
  const [openedPageAt] = useState(() => Date.now());
  const lasted = (trade.closedAt ?? openedPageAt) - trade.openedAt;
  // Picked by the mentor; until then the one where this trade reads best.
  const [picked, setPicked] = useState<string | null>(startsOn ?? null);
  const wanted = picked ?? timeframesFor(lasted).setup.api;
  const replay = useTradeCandles(trade, {
    interval: wanted,
    barsBefore: BARS_BEFORE,
    barsAfter: candlesAfter,
    opensOn: "end",
  });
  const { bars, shown, entryAt, status, interval } = replay;

  const given = useMemo(() => bars.map((b) => ({ ...b, time: b.time / 1000 })), [bars]);
  const tradeLines = useMemo(() => linesOf(trade), [trade]);
  const lastShown = bars[Math.min(shown, bars.length) - 1]?.time ?? 0;
  // A mark for something that hasn't happened yet would give the replay away.
  const markers = (showsTrade ? marksOf(trade) : []).filter(
    (m) => (bars.findLast((b) => b.time <= m.time)?.time ?? 0) <= lastShown,
  );

  // ---- Asked to show a pin: make sure it can be seen at all ----
  const goTo = pins?.goTo;
  const [wentTo, setWentTo] = useState<string>();
  if (goTo && goTo.key !== wentTo && status === "ready") {
    setWentTo(goTo.key);
    // Hidden by the replay, or not on these candles.
    if (goTo.at > lastShown) replay.toEnd();
    const showing = timeframeFor(goTo, trade, wanted);
    if (showing !== wanted) setPicked(showing);
  }
  // Only for candles that just arrived: otherwise the chart keeps its view and moves by itself.
  const pinAt = goTo ? candleOf(given, goTo.at, replay.barMs) : null;
  const withEntry = Math.min(shown - IN_VIEW, entryAt - BEFORE_ENTRY);

  if (status === "error")
    return (
      <p className="text-muted grid h-full place-items-center p-6 text-center text-[13px]">
        {replay.known
          ? "The prices for this trade couldn't be loaded. Check your connection, then open it again."
          : "Jaguar has no prices for this market, so the trade can't be drawn."}
      </p>
    );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <TradeChart
          symbol={trade.symbol}
          displayName={marketName(trade.symbol)}
          interval={interval || wanted}
          onIntervalChange={(next) => {
            setPicked(next);
            onTimeframe?.(next);
          }}
          drawingsFor={drawingsFor ?? `review-${tradeId}`}
          backtest={{
            bars: given,
            shown,
            view:
              pinAt !== null && pinAt < withEntry
                ? { from: pinAt - ROUND_A_PIN, to: pinAt + ROUND_A_PIN }
                : {
                    from: shown - withEntry <= MOST_IN_VIEW ? withEntry : shown - IN_VIEW,
                    to: shown + RIGHT_SPACE,
                  },
          }}
          zones={showsTrade ? trade : undefined}
          lines={ownLines ?? tradeLines}
          markers={markers}
          pins={pins}
          toolbarStart={toolbarStart}
          toolbarEnd={toolbarEnd}
        />
      </div>
      <ReplayBar replay={replay} wanted={wanted} madeUp={!!trade.madeUp} />
    </div>
  );
}

/** The replay's buttons, in one line as slim as the bars around it. */
function ReplayBar({
  replay,
  wanted,
  madeUp,
}: {
  replay: TradeCandles;
  wanted: string;
  madeUp: boolean;
}) {
  const { playing, atEnd, phase, speed, interval } = replay;
  const on = phase === "open" || phase === "now";
  const label = (value: string) => intervalSpec(value)?.label ?? value;
  return (
    <div
      role="group"
      aria-label="Replay"
      className="border-border flex h-10 shrink-0 items-center gap-0.5 border-t px-2 text-[12px]"
    >
      <button
        type="button"
        onClick={replay.togglePlay}
        disabled={replay.status !== "ready"}
        className="hover:bg-foreground/5 flex h-7 items-center gap-1.5 rounded-md px-2 font-medium disabled:opacity-40"
      >
        {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        {playing ? "Pause" : atEnd ? "Replay" : "Play"}
      </button>
      <BarButton label="Back to their entry" onClick={replay.toEntry}>
        <RotateCcw className="size-3.5" />
      </BarButton>
      <BarButton label="One candle back" onClick={() => replay.step(-1)}>
        <StepBack className="size-3.5" />
      </BarButton>
      <BarButton label="One candle on" onClick={() => replay.step(1)}>
        <StepForward className="size-3.5" />
      </BarButton>
      <BarButton
        label={`Speed: ${speed} times. Click to change`}
        onClick={() => replay.setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
      >
        <span className="tabular font-medium">{speed}x</span>
      </BarButton>
      <BarButton label="Show everything" onClick={replay.toEnd}>
        <SkipForward className="size-3.5" />
      </BarButton>
      <span className={cn("ml-2 font-medium", on ? "text-brand-ink" : "text-muted")}>
        {PHASES[phase]}
      </span>
      <span className="text-muted ml-auto truncate pl-3">
        {madeUp
          ? "Example: the trade and its candles are made up"
          : replay.isLoading && interval
            ? `Loading the ${label(wanted)} candles...`
            : interval && interval !== wanted
              ? `No ${label(wanted)} candles for this trade, so these are ${label(interval)}`
              : ""}
      </span>
    </div>
  );
}

function BarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="text-muted hover:text-foreground hover:bg-foreground/5 grid h-7 min-w-7 place-items-center rounded-md px-1"
    >
      {children}
    </button>
  );
}

/** Their levels. Without `onMove` a line can't be dragged. */
function linesOf({ entry, stop, target, side }: ReplayTrade): ChartLine[] {
  const line = (kind: "entry" | "sl" | "tp", price: number, title: string): ChartLine => ({
    id: kind,
    price,
    kind,
    title,
    style: "position",
  });
  return [
    line("entry", entry, side === "buy" ? "Buy" : "Sell"),
    ...(stop === null ? [] : [line("sl", stop, "Stop")]),
    ...(target === null ? [] : [line("tp", target, "Target")]),
  ];
}

const marksOf = ({ side, openedAt, exits }: ReplayTrade): ChartMarker[] => [
  { id: "in", time: openedAt, kind: "entry", side, tone: "neutral", text: "Entry" },
  ...exits.map((x, i): ChartMarker => ({
    id: `out-${i}`,
    time: x.at,
    kind: "exit",
    side,
    tone: x.won ? "profit" : "loss",
    text: x.label,
    price: x.price,
  })),
];
