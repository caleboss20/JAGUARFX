import { describe, expect, it } from "vitest";
import type { VelaBar } from "@/features/charting/bars";
import {
  chartRules,
  momentFrom,
  outcomeOf,
  readChart,
  tradeOf,
  type Candle,
  type ChartMoment,
  type ChartTrade,
} from "../chart-task";
import { progressOf, type Assignment } from "../class-rules";
import { exampleClasses } from "../../example/example-class";

const HOUR = 3_600_000;
const bar = (i: number): VelaBar => ({
  time: i * HOUR,
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 0,
});
const bars = Array.from({ length: 200 }, (_, i) => bar(i + 1));

describe("the moment students start from", () => {
  it("hides the candle still open then: its high and low belong to the future", () => {
    const at = 151 * HOUR; // the 150th candle closes now; the 151st opens
    const chart = momentFrom(bars, "1h", at, 20, true)!;
    expect(chart.shown).toBe(120);
    expect(chart.candles[chart.shown - 1][0]).toBe((150 * HOUR) / 1000);
    expect(chart.candles).toHaveLength(140);
    const halfway = momentFrom(bars, "1h", at + HOUR / 2, 20, true)!;
    expect(halfway.candles[halfway.shown - 1][0]).toBe((150 * HOUR) / 1000);
  });
  it("needs enough candles before and after", () => {
    expect(momentFrom(bars, "1h", 20 * HOUR, 20, true)).toBeNull();
    expect(momentFrom(bars, "1h", 199 * HOUR, 20, true)).toBeNull();
  });
});

/** Two seen candles at 100, then whatever comes. */
const chartOf = (...later: [number, number, number, number][]): ChartMoment => ({
  interval: "1h",
  shown: 2,
  hideMarket: true,
  candles: [[100, 101, 99, 100], [100, 101, 99, 100], ...later].map(
    (c, i) => [(i + 1) * 3600, ...c] as Candle,
  ),
});
const buy: ChartTrade = { side: "buy", entryAt: 1, stop: 90, target: 120, riskPct: 1 };

describe("how a trade on the chart ended", () => {
  it("at the target, at the stop, or still open on the last candle", () => {
    expect(outcomeOf(chartOf([100, 121, 99, 115]), buy)).toMatchObject({ reason: "target", r: 2 });
    expect(outcomeOf(chartOf([100, 105, 89, 95]), buy)).toMatchObject({ reason: "stop", r: -1 });
    expect(outcomeOf(chartOf([100, 106, 99, 105]), buy)).toMatchObject({ reason: "end", r: 0.5 });
  });
  it("counts the stop when one candle touches both, like the backtester", () => {
    expect(outcomeOf(chartOf([100, 125, 85, 110]), buy).reason).toBe("stop");
  });
  it("never uses candles from before they entered", () => {
    const later = { ...buy, entryAt: 2 };
    expect(outcomeOf(chartOf([100, 130, 80, 100], [100, 121, 99, 120]), later).r).toBe(2);
  });
  it("works the other way for a sell", () => {
    const sell: ChartTrade = { ...buy, side: "sell", stop: 110, target: 80 };
    expect(outcomeOf(chartOf([100, 101, 79, 85]), sell)).toMatchObject({ reason: "target", r: 2 });
  });
});

describe("an answer as a trade", () => {
  const chart = chartOf([100, 121, 99, 115]);
  const answer = { taskId: "t", answeredAt: 5, trade: buy };
  it("carries its risk, reward and result", () => {
    expect(tradeOf(chart, "EUR_USD", answer)).toMatchObject({
      riskPct: 1,
      reward: 2,
      resultPct: 2,
      closedAt: 5,
    });
  });
  it("is refused when it couldn't have happened", () => {
    const wrong = [{ entryAt: 0 }, { entryAt: 9 }, { entryAt: 1.5 }, { stop: 105 }, { stop: NaN }];
    for (const w of wrong)
      expect(tradeOf(chart, "EUR_USD", { ...answer, trade: { ...buy, ...w } })).toBeNull();
  });
});

describe("a chart assignment", () => {
  const [{ cls, students }] = exampleClasses(Date.parse("2026-12-18T12:00Z"));
  const task = cls.assignments.find((a) => a.chart) as Assignment;
  const now = task.startsAt + 2 * 86_400_000;
  const of = (name: string) =>
    progressOf(
      students.find((s) => s.id === name)!,
      task,
      now,
    );
  it("is finished by a trade or by staying out, and flags a broken rule", () => {
    expect(of("Ama Serwaa").standing).toBe("done");
    expect(of("Kojo Asante")).toMatchObject({ standing: "done", trades: [], counted: 1 });
    expect(of("Yaw Darko").standing).toBe("idle");
    expect(of("Kwame Boateng").trades[0].breaks).toEqual(["risk"]);
  });
  it("never applies rules about days and hours", () => {
    expect(chartRules(cls)).toMatchObject({ hours: null, maxTradesPerDay: null });
  });
  it("reads back as it was saved, and a damaged one is refused", () => {
    const chart = task.chart!;
    const again = JSON.parse(JSON.stringify(chart));
    expect(readChart(again)).toEqual(chart);
    for (const bad of [
      null,
      {},
      { ...chart, interval: "7m" },
      { ...chart, shown: 999 },
      { ...chart, candles: [...chart.candles, [1, 2, 1, 3, 2]] },
      { ...chart, candles: "x" },
    ])
      expect(readChart(bad)).toBeNull();
  });
});
