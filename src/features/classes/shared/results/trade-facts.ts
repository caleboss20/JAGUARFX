/**
 * What a mentor asks about one trade, worked out from what is already known:
 * each rule beside what the student did, how far the price went for and against
 * them, which session it was, how it ended, and what happened just before it.
 * No screen here; see mentor/components/trade-page.tsx.
 */
import type { VelaBar } from "@/features/charting/bars";
import { priceInR, type ReplayTrade } from "@/features/journal/replay-trade";
import { ANY_MARKET, marketName, type Assignment } from "../rules/class-rules";
import { dateIn } from "../rules/class-time";
import {
  hoursText,
  inWindow,
  SESSION_IDS,
  SESSIONS,
  SIDE_TEXT,
  type Break,
  type OpenTrade,
  type StudentTrade,
  type TradePrices,
  orderTypesText,
} from "../rules/trade-rules";

// ----------------------------------------------------------- rule by rule --

export type RuleRow = {
  rule: Break;
  name: string;
  /** What the mentor set. */
  set: string;
  /** What the student did. */
  did: string;
  /** null while the trade runs and only its end can tell. */
  kept: boolean | null;
  mustFollow: boolean;
};

/** How the student's day stood once this trade closed, counted as ruleBreaks counts it. */
export function dayWith(closed: StudentTrade[], t: StudentTrade, zone: string) {
  const day = dateIn(t.closedAt, zone);
  const upToIt = closed.filter(
    (x) => x.id === t.id || (x.closedAt < t.closedAt && dateIn(x.closedAt, zone) === day),
  );
  return { count: upToIt.length, resultPct: upToIt.reduce((sum, x) => sum + x.resultPct, 0) };
}

/** Only the rules that are switched on, in the order of the assignment form. */
export function ruleRows(
  t: StudentTrade | OpenTrade,
  task: Assignment,
  breaks: Break[],
  /** Every finished trade of the same assignment. */
  closed: StudentTrade[],
): RuleRow[] {
  const finished = "closedAt" in t ? t : null;
  const day = finished && dayWith(closed, finished, task.timeZone);
  const rows: RuleRow[] = [];
  const add = (rule: Break, name: string, set: string, did: string, known = true) =>
    rows.push({
      rule,
      name,
      set,
      did,
      kept: known ? !breaks.includes(rule) : null,
      mustFollow: (task.strict as Break[]).includes(rule),
    });

  if (task.symbol !== ANY_MARKET)
    add("market", "Market", marketName(task.symbol), marketName(t.symbol));
  if (task.maxRiskPct !== null)
    add(
      "risk",
      "Risk on the trade",
      `Up to ${task.maxRiskPct}%`,
      // Without a stop the risk can't be worked out, so it can't be called kept.
      t.riskPct === null ? "Unknown, no stop" : `${t.riskPct}%`,
      t.riskPct !== null,
    );
  if (task.needStop)
    add("noStop", "Stop loss", "On every trade", t.riskPct === null ? "None" : "Set");
  if (task.minReward !== null)
    add(
      "reward",
      "Risk to reward",
      `1:${task.minReward} or better`,
      t.reward === null ? "No target" : `1:${t.reward}`,
    );
  if (task.side)
    add("side", "Direction", sentence(SIDE_TEXT[task.side]), t.side === "buy" ? "Buy" : "Sell");
  if (task.orderTypes)
    add(
      "order",
      "Kind of order",
      sentence(orderTypesText(task.orderTypes)),
      t.orderType ? sentence(`${t.orderType} order`) : "Not recorded",
      !!t.orderType,
    );
  if (task.hours)
    add("hours", "Trading hours", sentence(hoursText(task.hours)), sessionText(t.openedAt));
  if (task.maxTradesPerDay !== null)
    add(
      "tooMany",
      "Trades in a day",
      `Up to ${task.maxTradesPerDay}`,
      day ? `Number ${day.count} that day` : "Known when it closes",
      !!day,
    );
  if (task.maxDailyLossPct !== null)
    add(
      "dayLoss",
      "Loss in a day",
      `Up to ${task.maxDailyLossPct}%`,
      !day
        ? "Known when it closes"
        : day.resultPct < 0
          ? `${(-day.resultPct).toFixed(1)}% down that day`
          : "Not down that day",
      !!day,
    );
  return rows;
}

const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

// --------------------------------------------------------------- the story --

/** The big sessions that were open at a moment: "London and New York". */
export function sessionText(t: number): string {
  const open = SESSION_IDS.filter((id) => inWindow(t, SESSIONS[id].window));
  return open.length
    ? new Intl.ListFormat("en-GB").format(open.map((id) => SESSIONS[id].name))
    : "Between sessions";
}

/** "45 sec", "12 min", "3 h 5 min", "2 days 4 h" */
export function lengthText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  const name = days === 1 ? "day" : "days";
  return hours % 24 ? `${days} ${name} ${hours % 24} h` : `${days} ${name}`;
}

/** An exit this close to the stop or target, compared with the stop's distance, was made by it. */
const AT_LEVEL = 0.05;

/** The stop and target it opened with: a stop moved later reads as "before either". */
export function endedAt({ entry, stop, target, exit }: TradePrices): string | null {
  if (exit === null) return null;
  const near = Math.abs(entry - (stop ?? target ?? entry)) * AT_LEVEL;
  if (stop !== null && Math.abs(exit - stop) <= near) return "At the stop";
  if (target !== null && Math.abs(exit - target) <= near) return "At the target";
  return stop === null && target === null ? "Closed by hand" : "Before stop or target";
}

/** The trade they finished last before opening this one: an entry soon after a loss is worth a talk. */
export function tradeBefore(closed: StudentTrade[], t: StudentTrade | OpenTrade) {
  const before = closed
    .filter((x) => x.id !== t.id && x.closedAt <= t.openedAt)
    .sort((x, y) => y.closedAt - x.closedAt)[0];
  return before ? { trade: before, gapMs: t.openedAt - before.closedAt } : null;
}

/**
 * The best and worst the trade stood at, in R. The candles it opened and closed in
 * also hold prices from before and after it, so they are left out, and only the
 * entry and exit themselves count from them. That makes the answer "about".
 * null with no stop, or when no whole candle fits inside the trade.
 */
export function furthest(
  trade: ReplayTrade,
  bars: VelaBar[],
  barMs: number,
  now: number,
): { best: number; worst: number } | null {
  if (trade.stop === null) return null;
  const end = trade.closedAt ?? now;
  const inside = bars.filter((b) => b.time > trade.openedAt && b.time + barMs <= end);
  if (inside.length === 0) return null;
  const points = [
    trade.entry,
    ...inside.flatMap((b) => [b.high, b.low]),
    ...trade.exits.map((x) => x.price),
  ].map((p) => priceInR(trade, p) ?? 0);
  return { best: Math.max(...points), worst: Math.min(...points) };
}
