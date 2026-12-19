import { expect, it } from "vitest";
import { exampleClasses } from "../../shared/example/example-class";
import { breakingText, explainRules } from "../rules-explained";
import { rulesText, SESSIONS, STRICT_RULES, type TradeRules } from "../../shared/rules/trade-rules";

const NOW = Date.UTC(2026, 11, 18, 12);
const place = { balance: 10_000, now: NOW, zone: "Africa/Accra" };
const all: TradeRules = {
  maxRiskPct: 1,
  maxDailyLossPct: 3,
  maxTradesPerDay: 1,
  needStop: true,
  minReward: 2,
  orderTypes: ["limit"],
  hours: [SESSIONS.newYork.window],
  side: "buy",
  strict: ["reward"],
  countBroken: true,
  timeZone: "UTC",
};
const one = (rule: string) => explainRules(all, place).find((e) => e.rule === rule)!;

it("explains every rule there is, and only the ones that are on", () => {
  const explained = explainRules(all, place);
  expect(explained.map((e) => e.rule).sort()).toEqual([...STRICT_RULES].sort());
  expect(explained).toHaveLength(rulesText(all).length);
  for (const { cls } of exampleClasses(NOW))
    expect(explainRules(cls, place)).toHaveLength(rulesText({ ...cls, countBroken: true }).length);
});
it("turns limits into money, from the class's balance", () => {
  expect(one("risk").why).toContain("$100 of a $10,000 balance");
  expect(one("dayLoss").why).toContain("$300");
  expect(one("reward").why).toContain("$20");
  expect(one("tooMany").limit).toBe("1 trade");
});
it("shows the hours on the student's own clock", () => {
  expect(one("hours").limit).toBe("New York");
  expect(one("hours").why).toContain("13:00 to 22:00"); // 08:00 to 17:00 in New York, in winter
});
it("says which rules must be followed, and what breaking one does", () => {
  expect(explainRules(all, place).filter((e) => e.isStrict)).toEqual([one("reward")]);
  const says = (r: TradeRules) => breakingText(r, explainRules(r, place));
  expect(says(all)).toContain("isn't allowed");
  expect(says(all)).toContain("any other rule");
  expect(says({ ...all, strict: [] })).not.toContain("must-follow");
  expect(says({ ...all, countBroken: false })).toContain("doesn't count");
  expect(says({ ...all, strict: [...STRICT_RULES] })).not.toContain("other");
});
