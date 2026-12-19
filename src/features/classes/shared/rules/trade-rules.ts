/**
 * The rules a mentor can set for students' trades. Every one is optional and
 * takes the mentor's own value: a class has a set, and each assignment can
 * change it. A rule marks a trade, so mentor and student can talk about it, and
 * the mentor decides whether a marked trade still counts. Any rule can also be
 * made strict: then the trade isn't allowed at all, and never counts.
 */
import type { EntryType } from "@/features/trade/paper-engine";
import { typedNumber } from "./class-text";
import { cityOf, clockIn, dateIn, isClockTime, isTimeZone } from "./class-time";

/** Part of a day when trades may be opened. Past midnight works: 22:00 to 02:00. */
export type TradingWindow = { from: string; to: string; zone: string };

/** The way a trade goes. */
export type TradeSide = "buy" | "sell";

/** Each rule, named by the mistake it catches. */
export const STRICT_RULES = [
  "noStop",
  "risk",
  "side",
  "reward",
  "tooMany",
  "dayLoss",
  "hours",
  "order",
] as const;
/** The rules a mentor can make a must. */
export type StrictRule = (typeof STRICT_RULES)[number];

/** All the rules of a class, or of one assignment. */
export type TradeRules = {
  /** Most to risk on one trade, in % of the balance. Here and below, null means the rule is off. */
  maxRiskPct: number | null;
  /** Most to lose in one day, in % of the balance. */
  maxDailyLossPct: number | null;
  maxTradesPerDay: number | null;
  /** Every trade needs a stop loss when it opens. */
  needStop: boolean;
  /** Risk to reward: 2 is 1:2, which means a target at least twice as far as the stop. */
  minReward: number | null;
  /** A trade must open inside one of these. */
  hours: TradingWindow[] | null;
  /** Only buys, or only sells; null means both are fine. */
  side: TradeSide | null;
  /** The kinds of order a trade may open with: ["limit"] is limit orders only. Null: any. */
  orderTypes: EntryType[] | null;
  /** The rules a student must follow. One that isn't switched on means nothing here. */
  strict: StrictRule[];
  /** Does a trade that broke a rule still count towards the number to do? */
  countBroken: boolean;
  /** Whose midnight ends a day. */
  timeZone: string;
};

/**
 * The big trading sessions, in each city's own office hours. They are kept in
 * the city's time zone, so they move with its clock changes and not the class's.
 */
export const SESSIONS = {
  asia: { name: "Asia", window: { from: "09:00", to: "18:00", zone: "Asia/Tokyo" } },
  london: { name: "London", window: { from: "08:00", to: "17:00", zone: "Europe/London" } },
  newYork: { name: "New York", window: { from: "08:00", to: "17:00", zone: "America/New_York" } },
} as const;
export type SessionId = keyof typeof SESSIONS;
export const SESSION_IDS = Object.keys(SESSIONS) as SessionId[];

const sameWindow = (a: TradingWindow, b: TradingWindow) =>
  a.from === b.from && a.to === b.to && a.zone === b.zone;
/** Which big session a window is, or undefined for the mentor's own hours. */
export const sessionOf = (w: TradingWindow): SessionId | undefined =>
  SESSION_IDS.find((id) => sameWindow(SESSIONS[id].window, w));

// ------------------------------------------------------------------ the form --

/** What a rule can be set to: wide, but enough to catch a slip of the finger. */
export const RULE_RANGE = {
  percent: { min: 0.1, max: 100 },
  trades: { min: 1, max: 100 },
  reward: { min: 0.1, max: 20 },
} as const;

/** What is wrong, by field, in words for the form. */
export type Problems<T> = Partial<Record<keyof T, string>>;

const within = (n: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(n) && n >= min && n <= max;

/**
 * What is wrong with the rules; empty when they can be saved. A rule that is off is never
 * wrong.
 */
export function ruleProblems(r: TradeRules): Problems<TradeRules> {
  const out: Problems<TradeRules> = {};
  for (const key of ["maxRiskPct", "maxDailyLossPct"] as const) {
    const limit = r[key];
    if (limit !== null && !within(limit, RULE_RANGE.percent)) out[key] = "Between 0.1% and 100%.";
  }
  if (
    r.maxTradesPerDay !== null &&
    !(Number.isInteger(r.maxTradesPerDay) && within(r.maxTradesPerDay, RULE_RANGE.trades))
  )
    out.maxTradesPerDay = "A whole number, 1 to 100.";
  if (r.minReward !== null && !within(r.minReward, RULE_RANGE.reward))
    out.minReward = "Between 0.1 and 20.";
  if (r.hours?.length === 0) out.hours = "Pick a session, or set your own hours.";
  else if (r.hours?.some((w) => !isWindow(w)))
    out.hours = "Pick a start and an end that are different.";
  if (!isTimeZone(r.timeZone)) out.timeZone = "Pick a time zone.";
  return out;
}

/**
 * Two different times in a zone that exists. The end may be earlier: that window passes
 * midnight.
 */
export const isWindow = (w: TradingWindow) =>
  isClockTime(w.from) && isClockTime(w.to) && w.from !== w.to && isTimeZone(w.zone);

/** Rules that work against each other or leave a gap. Advice only: the mentor may mean it. */
export function ruleAdvice(r: TradeRules): string[] {
  const out: string[] = [];
  if (r.maxRiskPct !== null && r.maxDailyLossPct !== null && r.maxRiskPct > r.maxDailyLossPct)
    out.push(
      `One full loss at ${r.maxRiskPct}% would already pass the ${r.maxDailyLossPct}% daily limit.`,
    );
  if (r.maxRiskPct !== null && !r.needStop)
    out.push(
      "Jaguar can't work out the risk of a trade with no stop loss. Switch on the stop loss rule to catch those.",
    );
  return out;
}

/** A rule's box as typed: off is null, and on but empty or unclear is NaN, so the form asks. */
export const ruleValue = (on: boolean, text: string) => (on ? typedNumber(text) : null);

// ------------------------------------------------------------------ in words --

export const hoursText = (windows: TradingWindow[]) =>
  new Intl.ListFormat("en-GB", { type: "disjunction" }).format(
    windows.map((w) => {
      const session = sessionOf(w);
      return session
        ? `the ${SESSIONS[session].name} session`
        : `${w.from} to ${w.to}, ${cityOf(w.zone)} time`;
    }),
  );

/** Every kind of order, in the order the screens show them. */
export const ORDER_TYPES = ["market", "limit", "stop"] as const satisfies readonly EntryType[];
/** "limit orders only", "limit or stop orders only" */
export const orderTypesText = (types: EntryType[]) =>
  `${new Intl.ListFormat("en-GB", { type: "disjunction" }).format(types)} orders only`;

export const SIDE_TEXT: Record<TradeSide, string> = { buy: "buys only", sell: "sells only" };

/** Only the rules that are on: ["up to 1% risk a trade", "a stop loss on every trade"]. */
export function rulesText(r: TradeRules): string[] {
  const out: string[] = [];
  const add = (rule: StrictRule, text: string) =>
    out.push(r.strict.includes(rule) ? `${text} (must follow)` : text);
  if (r.maxRiskPct !== null) add("risk", `up to ${r.maxRiskPct}% risk a trade`);
  if (r.needStop) add("noStop", "a stop loss on every trade");
  if (r.side) add("side", SIDE_TEXT[r.side]);
  if (r.orderTypes) add("order", orderTypesText(r.orderTypes));
  if (r.minReward !== null) add("reward", `risk to reward of 1:${r.minReward} or better`);
  if (r.maxTradesPerDay !== null)
    add(
      "tooMany",
      `up to ${r.maxTradesPerDay} ${r.maxTradesPerDay === 1 ? "trade" : "trades"} a day`,
    );
  if (r.maxDailyLossPct !== null) add("dayLoss", `up to ${r.maxDailyLossPct}% lost a day`);
  if (r.hours) add("hours", `only in ${hoursText(r.hours)}`);
  if (!r.countBroken) out.push("only trades that keep every rule count");
  return out;
}

// ------------------------------------------------------------------ checking --

/**
 * What Jaguar's own server says about a real trade: "proven" it saw it happen,
 * "late" it saw it too late to be sure, "wrong" its record says something else.
 */
export const TRADE_RECORDS = ["proven", "late", "wrong", "unchecked", "checking"] as const;
export type TradeRecord = (typeof TRADE_RECORDS)[number];

/** Beside a trade. "wrong" is shown as a mistake instead (BREAK_TEXT.record). */
export const RECORD_TEXT: Record<TradeRecord, string> = {
  proven: "Jaguar saw this trade open and close",
  late: "Real prices, but Jaguar saw it too late to be sure",
  wrong: "",
  unchecked: "Its prices couldn't be checked",
  checking: "Jaguar is checking this trade",
};

/**
 * A finished trade as a mentor sees it: in % and R, so classes with different balances
 * compare.
 */
export type StudentTrade = {
  id: string;
  /** The assignment it was made for. The example class has none, and goes by dates. */
  taskId?: string;
  /** Real trades only. */
  record?: TradeRecord;
  symbol: string;
  side: TradeSide;
  /** How it opened, when that was recorded. The student's word, like the stop. */
  orderType?: EntryType;
  /** One of the class's strategies, as the student tagged it. */
  strategy: string | null;
  openedAt: number;
  closedAt: number;
  /** What the stop it opened with would have lost, in % of the balance; null with no stop. */
  riskPct: number | null;
  /** Its target compared with its stop when it opened; null without both. */
  reward: number | null;
  /** Won or lost, in % of the balance. */
  resultPct: number;
  /** What they wrote for the mentor's questions, in the assignment's order. */
  replies?: string[];
  /** Left out for the made-up trades of the example class, and for a row with damaged prices. */
  prices?: TradePrices;
};

/** Where it opened and closed, to draw it on a chart. A stop or target it never had is null. */
export type TradePrices = {
  entry: number;
  stop: number | null;
  target: number | null;
  /** null while it runs. */
  exit: number | null;
};

/** A trade that is still running: everything but its end. */
export type OpenTrade = Omit<StudentTrade, "closedAt" | "resultPct" | "record">;

/** The result compared with what was risked (+2R is twice the risk); null with no stop. */
export const resultR = (t: StudentTrade) => (t.riskPct ? t.resultPct / t.riskPct : null);

/** "record" isn't a rule of the mentor's: the trade doesn't match what Jaguar's server saw. */
export type Break = StrictRule | "market" | "record";

/** Did it break a rule the student had to follow? Then it never counts. */
export const brokeStrict = (breaks: Break[], r: TradeRules) =>
  breaks.some((b) => (r.strict as Break[]).includes(b));
/** These never count, whatever the mentor chose: another exercise, or not what really happened. */
export const neverCounts = (b: Break) => b === "market" || b === "record";

/** Each mistake in a few words, the same on every screen. */
export const BREAK_TEXT: Record<Break, string> = {
  noStop: "No stop loss",
  risk: "Risked too much",
  market: "Traded another market",
  record: "Doesn't match Jaguar's own record",
  side: "Traded the wrong way",
  order: "Used another kind of order",
  hours: "Traded outside the hours",
  reward: "Aimed for too little",
  tooMany: "Too many trades in a day",
  dayLoss: "Lost too much in a day",
};

/** A mistake with the rule behind it: "Risked too much: the limit is 1%". */
export function breakDetail(b: Break, r: TradeRules, market: string): string {
  const why: Record<Break, string> = {
    noStop: "",
    risk: `the limit is ${r.maxRiskPct}%`,
    market: `this one is for ${market}`,
    record: "",
    side: r.side ? SIDE_TEXT[r.side] : "",
    order: r.orderTypes ? orderTypesText(r.orderTypes) : "",
    hours: `only in ${hoursText(r.hours ?? [])}`,
    reward: `risk to reward should be 1:${r.minReward} or better`,
    tooMany: `the limit is ${r.maxTradesPerDay}`,
    dayLoss: `the limit is ${r.maxDailyLossPct}%`,
  };
  return why[b] ? `${BREAK_TEXT[b]}: ${why[b]}` : BREAK_TEXT[b];
}

/** Adding percentages leaves dust such as 2.0000000000000004, which must not break a 2% limit. */
const DUST = 1e-9;
/** A target is rounded to the market's price step, so "2 times" can come out as 1.995. */
const REWARD_ROUNDING = 0.01;

/**
 * From the start up to the end, not including it. A window that passes midnight has two
 * parts.
 */
export function inWindow(t: number, w: TradingWindow): boolean {
  const clock = clockIn(t, w.zone);
  return w.from < w.to ? clock >= w.from && clock < w.to : clock >= w.from || clock < w.to;
}

/** The rules a trade breaks by itself. All of them are known the moment it opens. */
export function ownBreaks(t: OpenTrade, r: TradeRules): Break[] {
  const out: Break[] = [];
  if (r.needStop && t.riskPct === null) out.push("noStop");
  if (r.maxRiskPct !== null && t.riskPct !== null && t.riskPct > r.maxRiskPct + DUST)
    out.push("risk");
  if (r.minReward !== null && (t.reward ?? 0) < r.minReward - REWARD_ROUNDING) out.push("reward");
  if (r.side && t.side !== r.side) out.push("side");
  // Trades from before order types were recorded don't say, so they aren't judged by it.
  if (r.orderTypes && t.orderType && !r.orderTypes.includes(t.orderType)) out.push("order");
  if (r.hours && !r.hours.some((w) => inWindow(t.openedAt, w))) out.push("hours");
  return out;
}

/**
 * Every rule each trade broke. The daily ones follow the class's clock: a
 * trade belongs to the day it closed, when its result is known, and once a day
 * is past a limit, every later trade that day breaks it too.
 */
export function ruleBreaks(trades: StudentTrade[], r: TradeRules): Map<StudentTrade, Break[]> {
  const days = new Map<string, { count: number; resultPct: number }>();
  const out = new Map<StudentTrade, Break[]>();
  for (const t of [...trades].sort((x, y) => x.closedAt - y.closedAt)) {
    const date = dateIn(t.closedAt, r.timeZone);
    const day = days.get(date) ?? { count: 0, resultPct: 0 };
    day.count += 1;
    day.resultPct += t.resultPct;
    days.set(date, day);
    const breaks = ownBreaks(t, r);
    if (r.maxTradesPerDay !== null && day.count > r.maxTradesPerDay) breaks.push("tooMany");
    if (r.maxDailyLossPct !== null && -day.resultPct > r.maxDailyLossPct + DUST)
      breaks.push("dayLoss");
    out.set(t, breaks);
  }
  return out;
}
