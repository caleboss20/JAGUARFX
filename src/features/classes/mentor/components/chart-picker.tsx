"use client";
/**
 * Choosing the past moment of a chart assignment: a date and time, or a
 * surprise. The mentor sees exactly what students will see, and can play on.
 */
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CANDLES_AFTER,
  CHART_INTERVALS,
  type ChartInterval,
  type ChartMoment,
} from "../../shared/rules/chart-task";
import { cityOf, momentIn } from "../../shared/rules/class-time";
import { loadMoment, randomMoment } from "../load-moment";
import { Field, Select, Switch } from "../../shared/components/form-field";
import { TaskChart } from "./task-chart";
import { shortDay, clockTime } from "../../shared/components/words";

/** Nothing is kept until the candles are there and the moment is fair (momentFrom). */
export function ChartPicker({
  symbol,
  timeZone,
  now,
  chart,
  onChange,
  problem,
}: {
  symbol: string;
  timeZone: string;
  now: number;
  chart: ChartMoment | null;
  onChange: (chart: ChartMoment | null) => void;
  problem?: string;
}) {
  const [interval, setInterval] = useState<ChartInterval>(chart?.interval ?? "1h");
  const [after, setAfter] = useState<number>(40);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [state, setState] = useState<"idle" | "loading" | { wrong: string }>("idle");
  /** Only the newest request may answer: a slow earlier one must not replace it. */
  const newest = useRef(0);

  const load = async (at: number) => {
    if (!(at < now)) return setState({ wrong: "Pick a date and time in the past." });
    const request = ++newest.current;
    setState("loading");
    const found = await loadMoment(symbol, interval, at, after).catch((e: Error) => e);
    if (request !== newest.current) return;
    if (found instanceof Error)
      return setState({ wrong: "Prices couldn't load. Check your connection and try again." });
    if (!found)
      return setState({
        wrong: `No prices there for this timeframe. It reaches back about ${CHART_INTERVALS[interval].daysBack} days, and forex rests at weekends.`,
      });
    setState("idle");
    onChange({ ...found, hideMarket: chart?.hideMarket ?? true });
  };
  /** Other choices mean another chart, so the old one goes. */
  const change = (how: () => void) => {
    newest.current += 1;
    how();
    setState("idle");
    onChange(null);
  };
  const note = typeof state === "object" ? state.wrong : problem;

  return (
    <div className="bg-surface-raised rounded-xl p-5 sm:col-span-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          id="chart-interval"
          label="Each candle is"
          value={interval}
          onChange={(e) => change(() => setInterval(e.target.value as ChartInterval))}
        >
          {Object.entries(CHART_INTERVALS).map(([value, { name }]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </Select>
        <Select
          id="chart-after"
          label="Candles they can play"
          value={after}
          onChange={(e) => change(() => setAfter(Number(e.target.value)))}
        >
          {CANDLES_AFTER.map((n) => (
            <option key={n} value={n}>
              {n} candles
            </option>
          ))}
        </Select>
        <Field
          id="chart-date"
          label="Date in the past"
          type="date"
          value={date}
          onChange={(e) => change(() => setDate(e.target.value))}
        />
        <Field
          id="chart-time"
          label="Time"
          type="time"
          hint={`${cityOf(timeZone)} time. Students start here.`}
          value={time}
          onChange={(e) => change(() => setTime(e.target.value))}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={state === "loading"}
          onClick={() => load(momentIn(date, time, timeZone))}
        >
          {state === "loading" ? "Loading..." : "Show this moment"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={state === "loading"}
          onClick={() => {
            // The date typed before is not the moment shown, so it goes.
            setDate("");
            load(randomMoment(interval, after, now));
          }}
        >
          Surprise me
        </Button>
      </div>
      {note && (
        <p role="alert" className="text-brand-ink mt-3 text-[12.5px] font-medium">
          {note}
        </p>
      )}
      {chart && (
        <div className="mt-5">
          <p className="mb-3 text-[13px] leading-relaxed">
            <span className="font-semibold">
              {shortDay(startOf(chart), timeZone)} {yearOf(startOf(chart), timeZone)},{" "}
              {clockTime(startOf(chart), timeZone)}.
            </span>{" "}
            <span className="text-muted">
              This is what students see first. Press Next candle to see what comes after.
            </span>
          </p>
          <TaskChart key={startOf(chart)} chart={chart} symbol={symbol} />
          <div className="border-border mt-5 flex items-center justify-between gap-4 border-t pt-4">
            <div>
              <p className="text-[14px] font-semibold">Hide the market and the date</p>
              <p className="text-muted mt-0.5 text-[12.5px] leading-snug">
                So nobody can look up what happened next.
              </p>
            </div>
            <Switch
              on={chart.hideMarket}
              label="Hide the market and the date"
              onClick={() => onChange({ ...chart, hideMarket: !chart.hideMarket })}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** When the first hidden candle opened. */
const startOf = (chart: ChartMoment) => chart.candles[chart.shown][0] * 1000;

const yearOf = (t: number, timeZone: string) =>
  new Date(t).toLocaleDateString("en-GB", { year: "numeric", timeZone });
