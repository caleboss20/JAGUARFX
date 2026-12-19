import { describe, expect, it } from "vitest";
import {
  breakDetail,
  brokeStrict,
  resultR,
  ruleAdvice,
  ruleBreaks,
  ruleProblems,
  rulesText,
  SESSIONS,
  type StudentTrade,
  type TradeRules,
} from "../trade-rules";

import { readRules } from "../rules-form";

const HOUR = 3_600_000;
const noon = Date.parse("2026-12-18T12:00Z");
const FREE: TradeRules = {
  maxRiskPct: null,
  maxDailyLossPct: null,
  maxTradesPerDay: null,
  needStop: false,
  minReward: null,
  orderTypes: null,
  hours: null,
  side: null,
  strict: [],
  countBroken: true,
  timeZone: "UTC",
};
const trade = (o: Partial<StudentTrade> = {}): StudentTrade => ({
  id: "t",
  symbol: "EUR_USD",
  side: "buy",
  strategy: null,
  riskPct: 1,
  reward: 2,
  resultPct: 1,
  openedAt: noon,
  closedAt: noon,
  ...o,
});
const breaks = (rules: Partial<TradeRules>, ...trades: StudentTrade[]) => {
  const found = ruleBreaks(trades, { ...FREE, ...rules });
  return trades.map((t) => found.get(t));
};
const openedAt = (iso: string) => trade({ openedAt: Date.parse(iso) });

it("marks nothing when every rule is off", () => {
  expect(breaks({}, trade({ riskPct: null, reward: null, resultPct: -90 }))).toEqual([[]]);
});

describe("rules for one trade", () => {
  it("allows exactly the risk limit and marks more", () => {
    expect(breaks({ maxRiskPct: 1 }, trade(), trade({ riskPct: 1.1 }))).toEqual([[], ["risk"]]);
  });
  it("marks a missing stop only when the mentor asks for one", () => {
    const open = trade({ riskPct: null, reward: null });
    expect(breaks({ needStop: true }, open)).toEqual([["noStop"]]);
    expect(breaks({ maxRiskPct: 1 }, open)).toEqual([[]]);
  });
  it("marks a target that is too small or missing, not one rounded by the market", () => {
    expect(
      breaks(
        { minReward: 2 },
        trade({ reward: 1.995 }),
        trade({ reward: 1.5 }),
        trade({ reward: null }),
      ),
    ).toEqual([[], ["reward"], ["reward"]]);
  });
});

describe("trading hours", () => {
  it("follow the session's own city through a clock change", () => {
    const london = { hours: [SESSIONS.london.window] };
    // 07:30 UTC is 07:30 in London in winter and 08:30 in summer.
    expect(breaks(london, openedAt("2026-12-18T07:30Z"))).toEqual([["hours"]]);
    expect(breaks(london, openedAt("2026-06-18T07:30Z"))).toEqual([[]]);
    expect(breaks(london, openedAt("2026-12-18T17:00Z"))).toEqual([["hours"]]);
  });
  it("accept any of several, and hours that pass midnight", () => {
    const night = { from: "22:00", to: "02:00", zone: "UTC" };
    const hours = [SESSIONS.london.window, night];
    expect(
      breaks(
        { hours },
        openedAt("2026-12-18T09:00Z"),
        openedAt("2026-12-18T23:00Z"),
        openedAt("2026-12-18T01:59Z"),
        openedAt("2026-12-18T02:00Z"),
      ),
    ).toEqual([[], [], [], ["hours"]]);
  });
});

describe("rules that count over a day", () => {
  const closed = (hours: number, resultPct = 1) =>
    trade({ closedAt: noon + hours * HOUR, resultPct });

  it("mark only the trades past the day's number, in the order they closed", () => {
    expect(breaks({ maxTradesPerDay: 2 }, closed(2), closed(0), closed(1), closed(24))).toEqual([
      ["tooMany"],
      [],
      [],
      [],
    ]);
  });
  it("use the class's midnight", () => {
    const pair = [closed(10), closed(13)]; // 22:00 and 01:00 in UTC; the same day in New York
    expect(breaks({ maxTradesPerDay: 1 }, ...pair)).toEqual([[], []]);
    expect(breaks({ maxTradesPerDay: 1, timeZone: "America/New_York" }, ...pair)).toEqual([
      [],
      ["tooMany"],
    ]);
  });
  it("allow exactly the daily loss, count wins back, and mark what goes past it", () => {
    const three = [closed(0, -0.1), closed(1, -0.1), closed(2, -0.1)]; // adds up to 0.30000000000000004
    expect(breaks({ maxDailyLossPct: 0.3 }, ...three)).toEqual([[], [], []]);
    expect(breaks({ maxDailyLossPct: 0.3 }, ...three, closed(3, -0.1))[3]).toEqual(["dayLoss"]);
    expect(breaks({ maxDailyLossPct: 0.3 }, closed(0, 0.2), closed(1, -0.4))).toEqual([[], []]);
  });
});

it("says the rules that are on, and why a trade was marked", () => {
  const own = { from: "09:00", to: "11:00", zone: "Africa/Accra" };
  const rules = { ...FREE, maxRiskPct: 1, needStop: true, hours: [SESSIONS.london.window, own] };
  expect(rulesText(FREE)).toEqual([]);
  expect(rulesText(rules)).toEqual([
    "up to 1% risk a trade",
    "a stop loss on every trade",
    "only in the London session or 09:00 to 11:00, Accra time",
  ]);
  expect(breakDetail("risk", rules, "EUR/USD")).toBe("Risked too much: the limit is 1%");
  expect(breakDetail("noStop", rules, "EUR/USD")).toBe("No stop loss");
});

it("calls the Tokyo session Asia, and tells students when only clean trades count", () => {
  expect(rulesText({ ...FREE, hours: [SESSIONS.asia.window], countBroken: false })).toEqual([
    "only in the Asia session",
    "only trades that keep every rule count",
  ]);
});

it("advises about rules that clash or leave a gap, and never refuses them", () => {
  const clash = { ...FREE, maxRiskPct: 5, maxDailyLossPct: 3 };
  expect(ruleAdvice(clash)).toHaveLength(2);
  expect(ruleProblems(clash)).toEqual({});
  expect(ruleAdvice({ ...FREE, maxRiskPct: 3, maxDailyLossPct: 3, needStop: true })).toEqual([]);
});

it("refuses hours that are empty or the same at both ends", () => {
  const same = { from: "09:00", to: "09:00", zone: "UTC" };
  expect(ruleProblems({ ...FREE, hours: [] }).hours).toBeTruthy();
  expect(ruleProblems({ ...FREE, hours: [same] }).hours).toBeTruthy();
  expect(ruleProblems({ ...FREE, hours: [{ ...same, to: "08:00" }] })).toEqual({});
});

it("says which rules must be followed, and only for rules that are on", () => {
  const rules: TradeRules = { ...FREE, minReward: 2, needStop: true, strict: ["reward", "risk"] };
  expect(rulesText(rules)).toEqual([
    "a stop loss on every trade",
    "risk to reward of 1:2 or better (must follow)",
  ]);
  expect(breakDetail("reward", rules, "")).toBe(
    "Aimed for too little: risk to reward should be 1:2 or better",
  );
  expect(brokeStrict(["reward"], rules)).toBe(true);
  expect(brokeStrict(["noStop", "market"], rules)).toBe(false);
});

it("gives a result in R only when the risk is known", () => {
  expect(resultR(trade({ riskPct: 0.5, resultPct: 1 }))).toBe(2);
  expect(resultR(trade({ riskPct: null }))).toBeNull();
});

it("marks a sell when the mentor asked for buys only, and nothing when both are fine", () => {
  const trades = [trade(), trade({ side: "sell" })];
  expect(breaks({ side: "buy" }, ...trades)).toEqual([[], ["side"]]);
  expect(breaks({ side: "sell" }, ...trades)).toEqual([["side"], []]);
  expect(breaks({}, ...trades)).toEqual([[], []]);
  expect(rulesText({ ...FREE, side: "buy" })).toEqual(["buys only"]);
  expect(breakDetail("side", { ...FREE, side: "buy" }, "")).toBe("Traded the wrong way: buys only");
});

describe("kinds of order", () => {
  const limitOnly: Partial<TradeRules> = { orderTypes: ["limit"] };
  it("marks another kind, and never a trade that doesn't say", () => {
    expect(
      breaks(limitOnly, trade({ orderType: "limit" }), trade({ orderType: "market" }), trade()),
    ).toEqual([[], ["order"], []]);
  });
  it("is said in words, with what was asked for", () => {
    const rules = { ...FREE, orderTypes: ["limit", "stop"] as const, strict: ["order"] as const };
    const r: TradeRules = {
      ...rules,
      orderTypes: [...rules.orderTypes],
      strict: [...rules.strict],
    };
    expect(rulesText(r)).toEqual(["limit or stop orders only (must follow)"]);
    expect(breakDetail("order", r, "")).toContain("limit or stop orders only");
  });
  it("is no rule when none or all are picked", () => {
    for (const orderTypes of [[], ["market", "limit", "stop"]])
      expect(readRules({ orderTypes } as Partial<TradeRules>, "UTC").orderTypes).toBeNull();
    expect(
      readRules({ orderTypes: ["limit", "fast"] } as unknown as TradeRules, "UTC").orderTypes,
    ).toEqual(["limit"]);
  });
});
