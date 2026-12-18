/**
 * The trade rules as they are on screen: a switch for each, and the text in
 * its box. A rule switched off keeps what was typed, so switching it back on
 * brings the value back. Used by the class form, by each assignment and
 * by levels with rules of their own.
 */
import { asList, asRecord, asValues } from "@/lib/stored";
import { isTimeZone } from "./class-time";
import {
  isWindow,
  ruleValue,
  SESSION_IDS,
  sessionOf,
  SESSIONS,
  type SessionId,
  type TradeRules,
  type TradeSide,
  type TradingWindow,
} from "./trade-rules";

export type RuleBox = { on: boolean; value: string };

export type RulesForm = {
  risk: RuleBox;
  stop: boolean;
  reward: RuleBox;
  dayTrades: RuleBox;
  dayLoss: RuleBox;
  hours: {
    on: boolean;
    sessions: SessionId[];
    /** The mentor's own hours, in the class's time zone. */
    own: boolean;
    from: string;
    to: string;
  };
  /** null is both: buys and sells. */
  side: TradeSide | null;
  countBroken: boolean;
};

const OFF: RuleBox = { on: false, value: "" };

/** Every rule off and empty: choosing them is the mentor's job, not ours. */
export const NO_RULES: RulesForm = {
  risk: OFF,
  stop: false,
  reward: OFF,
  dayTrades: OFF,
  dayLoss: OFF,
  hours: { on: false, sessions: [], own: false, from: "", to: "" },
  side: null,
  countBroken: true,
};

export const rulesOf = (f: RulesForm, timeZone: string): TradeRules => ({
  maxRiskPct: ruleValue(f.risk.on, f.risk.value),
  needStop: f.stop,
  minReward: ruleValue(f.reward.on, f.reward.value),
  maxTradesPerDay: ruleValue(f.dayTrades.on, f.dayTrades.value),
  maxDailyLossPct: ruleValue(f.dayLoss.on, f.dayLoss.value),
  hours: f.hours.on
    ? [
        ...f.hours.sessions.map((id) => ({ ...SESSIONS[id].window })),
        ...(f.hours.own ? [{ from: f.hours.from, to: f.hours.to, zone: timeZone }] : []),
      ]
    : null,
  side: f.side,
  countBroken: f.countBroken,
  timeZone,
});

const boxOf = (n: number | null): RuleBox => (n === null ? OFF : { on: true, value: String(n) });

/** Saved rules, back on screen to be changed. */
export function rulesFormOf(r: TradeRules): RulesForm {
  const windows = r.hours ?? [];
  const own = windows.find((w) => !sessionOf(w));
  return {
    risk: boxOf(r.maxRiskPct),
    stop: r.needStop,
    reward: boxOf(r.minReward),
    dayTrades: boxOf(r.maxTradesPerDay),
    dayLoss: boxOf(r.maxDailyLossPct),
    hours: {
      on: r.hours !== null,
      sessions: SESSION_IDS.filter((id) => windows.some((w) => sessionOf(w) === id)),
      own: !!own,
      from: own?.from ?? "",
      to: own?.to ?? "",
    },
    side: r.side,
    countBroken: r.countBroken,
  };
}

const textIn = (v: unknown) => (typeof v === "string" ? v : "");
function readBox(v: unknown): RuleBox {
  const saved = asRecord<Record<string, unknown>>(v) ?? {};
  return { on: saved.on === true, value: textIn(saved.value) };
}

/** Anything but a clear "buy" or "sell" is both. */
export const readSide = (v: unknown): TradeSide | null => (v === "buy" || v === "sell" ? v : null);

const numberOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function readHours(v: unknown): TradingWindow[] | null {
  const windows = asList<TradingWindow>(v).filter(isWindow);
  return windows.length > 0 ? windows : null;
}

/** Saved rules. Those saved before a rule existed read it as off. */
export const readRules = (v: Partial<TradeRules>, zone: string): TradeRules => ({
  maxRiskPct: numberOrNull(v.maxRiskPct),
  needStop: v.needStop === true,
  minReward: numberOrNull(v.minReward),
  hours: readHours(v.hours),
  side: readSide(v.side),
  countBroken: v.countBroken !== false,
  maxTradesPerDay: numberOrNull(v.maxTradesPerDay),
  maxDailyLossPct: numberOrNull(v.maxDailyLossPct),
  timeZone: isTimeZone(v.timeZone) ? v.timeZone : zone,
});

/** Half-filled rules as saved; anything odd is off. */
export function readRulesForm(v: unknown): RulesForm {
  const saved = asRecord<Record<string, unknown>>(v) ?? {};
  const hours = asRecord<Record<string, unknown>>(saved.hours) ?? {};
  const picked = asValues(hours.sessions);
  return {
    risk: readBox(saved.risk),
    stop: saved.stop === true,
    reward: readBox(saved.reward),
    dayTrades: readBox(saved.dayTrades),
    dayLoss: readBox(saved.dayLoss),
    hours: {
      on: hours.on === true,
      sessions: SESSION_IDS.filter((id) => picked.includes(id)),
      own: hours.own === true,
      from: textIn(hours.from),
      to: textIn(hours.to),
    },
    side: readSide(saved.side),
    countBroken: saved.countBroken !== false,
  };
}
