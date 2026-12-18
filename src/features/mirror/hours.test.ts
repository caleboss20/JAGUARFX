import { describe, expect, it } from "vitest";
import { bestWorst, hourRange, hourStats, partOfDay, secondOpinion } from "./hours";

const at = (h: number) => new Date(2026, 11, 1, h, 10).getTime();
const t = (h: number, pnl: number, side: "buy" | "sell" = "buy") => ({
  symbol: "EUR_USD",
  side,
  openedAt: at(h),
  pnl,
});

describe("hours", () => {
  it("finds best and worst hours", () => {
    const list = [t(9, 50), t(9, 40), t(9, -10), t(15, -30), t(15, -20), t(15, 5)];
    const bw = bestWorst(hourStats(list))!;
    expect(bw.best[0].hour).toBe(9);
    expect(bw.worst[0].hour).toBe(15);
  });
  it("gives a second opinion only with 5+ trades", () => {
    const few = [t(9, 10), t(9, -5)];
    expect(secondOpinion(few, { symbol: "EUR_USD", side: "buy", now: at(9) })).toBeNull();
    const many = [t(9, 10), t(9, -5), t(9, -5), t(9, -5), t(9, 20)];
    expect(secondOpinion(many, { symbol: "EUR_USD", side: "buy", now: at(9) })).toContain(
      "2 of 5 won",
    );
  });
});

describe("hourRange and partOfDay", () => {
  it("names the hour with am or pm, said once when both ends share it", () => {
    expect(hourRange(12)).toBe("12–1 pm");
    expect(hourRange(9)).toBe("9–10 am");
    expect(hourRange(11)).toBe("11 am–12 pm");
    expect(hourRange(23)).toBe("11 pm–12 am");
    expect(hourRange(0)).toBe("12–1 am");
  });
  it("says which part of the day it is", () => {
    expect([4, 5, 11, 12, 16, 17, 20, 21].map(partOfDay)).toEqual([
      "night",
      "morning",
      "morning",
      "afternoon",
      "afternoon",
      "evening",
      "evening",
      "night",
    ]);
  });
});
