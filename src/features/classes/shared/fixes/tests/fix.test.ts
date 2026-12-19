import { describe, expect, it } from "vitest";
import type { Drawing } from "@/features/trade/drawings-store";
import { asBackdrop, chartToSend, drawingsToSend, readClassChart } from "../class-chart";
import {
  changesBetween,
  fixProblem,
  readFix,
  readFixDraft,
  readFixRows,
  turned,
  type FixDraft,
  type Levels,
} from "../fix";
import { playOut } from "../play-out";

const line = (id: string, more: object = {}) =>
  ({ id, type: "hline", a: { time: 1_766_000_000, price: 1.1 }, ...more }) as Drawing;
const chart = {
  symbol: "EUR_USD",
  interval: "5m",
  until: 1_766_000_000_000,
  drawings: [line("a")],
};
const buy: Levels = { side: "buy", entry: 1.1, stop: 1.09, target: 1.12 };

describe("a chart that is sent to a class", () => {
  it("leaves out only what can't be sent", () => {
    const list = [
      line("a"),
      line("link", { label: "see evil.com" }),
      line("hidden", { label: "a\u202Eb" }),
      line("long", { label: "x".repeat(201) }),
      line("field", { "not a name!": 1 }),
      line("b", { label: "Support", color: undefined }),
    ];
    expect(drawingsToSend(list).map((d) => d.id)).toEqual(["a", "b"]);
  });
  it("keeps the newest when there are too many, or they are too big", () => {
    const many = Array.from({ length: 130 }, (_, i) => line(`d${i}`));
    const sent = drawingsToSend(many);
    expect([sent.length, sent.at(-1)?.id]).toEqual([100, "d129"]);
    const big = Array.from({ length: 90 }, (_, i) =>
      line(`b${i}`, { note: Array.from({ length: 5 }, () => "y".repeat(190)) }),
    );
    expect(JSON.stringify(chartToSend({ ...chart, drawings: big })).length).toBeLessThan(60_000);
  });
  it("reads one back, and refuses nonsense", () => {
    expect(readClassChart(chartToSend(chart))).toEqual(chart);
    const odd = [line("a"), null, { id: 4 }, line("n", { a: { time: "x", price: 1 } })];
    expect(readClassChart({ ...chart, drawings: odd })?.drawings).toHaveLength(1);
    for (const bad of [null, 4, {}, { ...chart, symbol: "EVIL" }, { ...chart, interval: "soon" }])
      expect(readClassChart(bad)).toBeNull();
  });
  it("fades a copy under the mentor's, and leaves the original alone", () => {
    const mine = line("a", { color: "#f00" });
    expect(asBackdrop([mine])[0]).toMatchObject({ id: "mine-a", dash: "dotted", locked: true });
    expect(mine).toMatchObject({ id: "a", color: "#f00" });
  });
});

describe("a corrected chart", () => {
  const draft: FixDraft = { ...buy, words: "Wait.", notes: [{ at: 1, price: 1.1, words: "Here" }] };
  it("says what still has to change", () => {
    expect(fixProblem(draft)).toBeNull();
    expect(fixProblem({ ...draft, words: "", notes: [], stop: null, target: null })).toBeNull();
    for (const bad of [
      { stop: 1.2 },
      { target: 1.05 },
      { side: "sell" as const },
      { entry: 0 },
      { words: "see evil.com" },
      { words: "x".repeat(2001) },
      { notes: [{ at: 1, price: 1.1, words: " " }] },
      { notes: [{ at: 1, price: 1.1, words: "evil.com" }] },
    ])
      expect(fixProblem({ ...draft, ...bad })).toBeTruthy();
  });
  it("turns round with the same distances", () => {
    expect(turned(buy)).toEqual({ side: "sell", entry: 1.1, stop: 1.11, target: 1.08 });
    expect(turned(turned(buy))).toEqual(buy);
  });
  it("lists what is different", () => {
    const changes = changesBetween(buy, { ...buy, stop: 1.095 });
    expect(changes.filter((c) => !c.isSame).map((c) => [c.name, c.mine, c.theirs])).toEqual([
      ["Stop", "1.09000", "1.09500"],
      ["Risk to reward", "1:2", "1:4"],
    ]);
  });
  it("reads the database's answer, and a damaged one as nothing", () => {
    const row = {
      id: "f",
      trade: null,
      words: "Wait",
      chart,
      ...buy,
      notes: [{ words: "Here", at: 5, price: 1.1 }, { words: 4 }],
      made_at: "2026-12-19T10:00:00Z",
    };
    expect(readFix(row)).toMatchObject({ trade: null, entry: 1.1, notes: [{ words: "Here" }] });
    for (const bad of [null, {}, { ...row, entry: "1" }, { ...row, chart: {} }])
      expect(readFix(bad)).toBeNull();
    const rows = readFixRows([
      { ...row, symbol: "EUR_USD", sent_to: 8, seen_by: 2, questions: 1 },
      { id: 4 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].reach).toEqual({ sentTo: 8, seenBy: 2, questions: 1 });
  });
  it("starts a damaged draft from the trade itself", () => {
    expect(readFixDraft("{", buy)).toEqual({ ...buy, words: "", notes: [] });
    expect(readFixDraft({ ...draft, stop: "x" }, buy)).toEqual({ ...draft, stop: null });
  });
});

describe("what it would have done", () => {
  const bar = (time: number, low: number, high: number, close = (low + high) / 2) => ({
    time,
    open: low,
    high,
    low,
    close,
    volume: 0,
  });
  const play = (bars: ReturnType<typeof bar>[], levels = buy) => playOut(bars, levels, 5);
  it("waits for its entry, then its target or its stop", () => {
    const wait = bar(0, 1.11, 1.115);
    expect(play([wait, bar(10, 1.099, 1.105), bar(20, 1.1, 1.121)])).toMatchObject({
      state: "target",
    });
    expect(play([wait, bar(10, 1.099, 1.105), bar(20, 1.1, 1.121)])?.r).toBeCloseTo(2);
    expect(play([wait, bar(10, 1.099, 1.105), bar(20, 1.08, 1.1)])).toMatchObject({
      state: "stop",
      r: -1,
    });
    expect(play([wait, bar(10, 1.11, 1.13)])).toEqual({ state: "never", r: null });
  });
  it("counts the stop when one candle touches both, and no target in the candle that filled it", () => {
    expect(play([bar(0, 1.099, 1.101), bar(10, 1.08, 1.13)])?.state).toBe("stop");
    expect(play([bar(0, 1.099, 1.13)])?.state).toBe("open");
  });
  it("works for a sell, and without a stop", () => {
    const sell = turned(buy);
    expect(play([bar(0, 1.1, 1.101), bar(10, 1.07, 1.1)], sell)?.r).toBeCloseTo(2);
    const open = play([bar(0, 1.09, 1.11)], { ...buy, stop: null });
    expect(open).toEqual({ state: "open", r: null });
  });
  it("knows nothing before the first candle", () => {
    expect(playOut([bar(10, 1, 2)], buy, 5)).toBeNull();
  });
});
