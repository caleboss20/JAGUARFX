/**
 * A class's rules the way a beginner reads them: the limit in a few large
 * letters, what it means, and why it helps. Money is worked out from the class's
 * balance, and hours are shown on the student's own clock.
 *
 * `rulesText` in trade-rules.ts is the short version, for one line. A test keeps
 * the two in step, so a new rule can't be missing here.
 */
import { formatMoney } from "@/lib/format";
import { cityOf, clockIn, dateIn, momentIn } from "../shared/rules/class-time";
import {
  orderTypesText,
  SESSIONS,
  sessionOf,
  type StrictRule,
  type TradeRules,
  type TradingWindow,
} from "../shared/rules/trade-rules";

/** One rule, ready for the page. */
export type ExplainedRule = {
  rule: StrictRule;
  /** The limit itself, large on the page: "1%" */
  limit: string;
  /** What it limits: "Most to risk on one trade" */
  name: string;
  why: string;
  /** The student must follow it: a trade that breaks it isn't allowed. */
  isStrict: boolean;
};

/** What the words depend on besides the rules. */
type Place = {
  /** The class's starting balance. */
  balance: number;
  now: number;
  /** The student's own time zone. */
  zone: string;
};

/** "$10,000", and the cents only when there are some. */
const inDollars = (amount: number) => formatMoney(amount).replace(/\.00$/, "");

/** Only the rules that are on, each in the student's own money and on their own clock. */
export function explainRules(r: TradeRules, { balance, now, zone }: Place): ExplainedRule[] {
  const out: ExplainedRule[] = [];
  const add = (rule: StrictRule, limit: string, name: string, why: string) =>
    out.push({ rule, limit, name, why, isStrict: r.strict.includes(rule) });
  const ofBalance = (pct: number) => inDollars((balance * pct) / 100);

  if (r.maxRiskPct !== null)
    add(
      "risk",
      `${r.maxRiskPct}%`,
      "Most to risk on one trade",
      `That is ${ofBalance(r.maxRiskPct)} of a ${inDollars(balance)} balance: the most one losing trade should cost you.`,
    );
  if (r.needStop)
    add(
      "noStop",
      "Stop loss",
      "On every trade",
      "It closes a losing trade for you, so you know the most you can lose before you start.",
    );
  if (r.side)
    add(
      "side",
      r.side === "buy" ? "Buys only" : "Sells only",
      "One direction",
      `You practise one thing at a time. ${r.side === "buy" ? "Sells" : "Buys"} break this rule.`,
    );
  if (r.orderTypes) {
    const only = orderTypesText(r.orderTypes);
    add(
      "order",
      only[0].toUpperCase() + only.slice(1),
      "How you get in",
      r.orderTypes.includes("market")
        ? "Pick this kind of order in the order panel before you place the trade."
        : "You set your price first and wait for the market to come to you, so you don't chase it.",
    );
  }
  if (r.minReward !== null)
    add(
      "reward",
      `1:${r.minReward}`,
      "Risk to reward, or better",
      `If you risk $10, aim to make ${inDollars(10 * r.minReward)} or more. Set your target that far away.`,
    );
  if (r.maxTradesPerDay !== null)
    add(
      "tooMany",
      `${r.maxTradesPerDay} ${r.maxTradesPerDay === 1 ? "trade" : "trades"}`,
      "Most in one day",
      "After that you are done for the day. It helps you not to chase a loss.",
    );
  if (r.maxDailyLossPct !== null)
    add(
      "dayLoss",
      `${r.maxDailyLossPct}%`,
      "Most to lose in one day",
      `That is ${ofBalance(r.maxDailyLossPct)}. When you reach it, stop until tomorrow.`,
    );
  if (r.hours)
    add(
      "hours",
      r.hours.map(hoursName).join(" or "),
      "When to open trades",
      `On your clock: ${r.hours.map((w) => onClock(w, now, zone)).join(", or ")}.`,
    );
  return out;
}

const hoursName = (w: TradingWindow) => {
  const session = sessionOf(w);
  return session ? SESSIONS[session].name : `${w.from} to ${w.to} in ${cityOf(w.zone)}`;
};

/** Today's hours, because a city's clock change moves them against the student's. */
function onClock(w: TradingWindow, now: number, zone: string): string {
  const today = dateIn(now, w.zone);
  const at = (time: string) => clockIn(momentIn(today, time, w.zone), zone);
  return `${at(w.from)} to ${at(w.to)}`;
}

/** What breaking a rule does, in one or two sentences above the rules. */
export function breakingText(r: TradeRules, explained: ExplainedRule[]): string {
  const strict = explained.filter((e) => e.isStrict).length;
  const out: string[] = [];
  if (strict > 0) out.push("A trade that breaks a must-follow rule isn't allowed.");
  if (strict < explained.length) {
    const which = strict > 0 ? "any other rule" : "a rule";
    out.push(
      r.countBroken
        ? `If you break ${which}, the trade is marked so you and your mentor can talk about it. It still counts.`
        : `If you break ${which}, the trade is marked and doesn't count.`,
    );
  }
  return out.join(" ");
}
