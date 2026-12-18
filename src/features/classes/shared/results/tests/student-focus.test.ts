import { describe, expect, it } from "vitest";
import { exampleClasses } from "../../example/example-class";
import type { JudgedTrade } from "../performance";
import { focusOn } from "../student-focus";
import type { Break } from "../../rules/trade-rules";

const task = exampleClasses(Date.parse("2026-12-18T12:00Z"))[0].cls.assignments[0];
const trade = (resultPct: number, ...breaks: Break[]): JudgedTrade => ({
  task,
  trade: {
    id: "t",
    symbol: "EUR_USD",
    side: "buy",
    strategy: null,
    openedAt: 0,
    closedAt: 0,
    riskPct: 1,
    reward: 2,
    resultPct,
    breaks,
  },
});
const times = (n: number, t: JudgedTrade) => Array.from({ length: n }, () => t);

describe("one student up close", () => {
  it("compares the first half of their trades with the later half", () => {
    const f = focusOn([...times(4, trade(1, "risk")), ...times(7, trade(1))]);
    expect(f.halves).toEqual({
      before: { trades: 5, kept: 1 },
      after: { trades: 6, kept: 6 },
    });
  });
  it("says nothing from a few trades", () =>
    expect(focusOn(times(9, trade(1)))).toEqual({ halves: null, pays: null, mistakes: [] }));
  it("shows what keeping the rules was worth, once both sides have enough trades", () => {
    const kept = times(5, trade(2));
    expect(focusOn([...kept, ...times(5, trade(-1, "noStop"))]).pays).toEqual({
      kept: 2,
      broken: -1,
    });
    expect(focusOn([...kept, ...times(4, trade(-1, "noStop"))]).pays).toBeNull();
  });
  it("leaves out trades with no stop: they have no R", () => {
    const noStop = trade(-9, "noStop");
    noStop.trade.riskPct = null;
    expect(focusOn([...times(5, trade(2)), ...times(5, noStop)]).pays).toBeNull();
  });
  it("lists mistakes, the most frequent first, and how many are recent", () => {
    const f = focusOn([trade(1, "risk"), trade(1, "hours", "risk"), trade(1), trade(1, "risk")]);
    expect(f.mistakes).toEqual([
      { id: "risk", times: 3, lately: 1 },
      { id: "hours", times: 1, lately: 0 },
    ]);
  });
});
