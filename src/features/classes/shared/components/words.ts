/** Small bits of wording the class screens share. */
import { CHART_INTERVALS } from "../rules/chart-task";
import type { StudentTrade } from "../rules/trade-rules";
import { marketName, type Assignment, type MentorClass } from "../rules/class-rules";
import { cityOf, deviceTimeZone, nextLesson } from "../rules/class-time";

/** "Fri, 18 Dec", on this device's calendar or the class's. */
export const shortDay = (t: number, timeZone?: string) =>
  new Date(t).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });

/**
 * A trade in a few words: "Buy limit EUR/USD", "Sell EUR/USD at market", or only "Buy
 * EUR/USD" when how it opened wasn't recorded. The same on every class screen.
 */
export const tradeText = (t: Pick<StudentTrade, "side" | "symbol" | "orderType">) => {
  const verb = t.side === "buy" ? "Buy" : "Sell";
  const market = marketName(t.symbol);
  if (t.orderType === "market") return `${verb} ${market} at market`;
  return [verb, t.orderType, market].filter(Boolean).join(" ");
};

/** "18:00", on this device's clock or the class's. */
export const clockTime = (t: number, timeZone?: string) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

/** "just now", "4 minutes ago", and the day and time once it is an hour old. */
export function sinceText(t: number, now: number): string {
  const minutes = Math.floor((now - t) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  return `${shortDay(t)} at ${clockTime(t)}`;
}

/** "1 student", "4 students" */
export const studentCount = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

/** "30 days", or "Until I change it". */
export const inviteLength = (days: number | null) =>
  days === null ? "Until I change it" : `${days} days`;

/** "Next lesson Fri, 18 Dec at 18:00", with the mentor's own clock beside it when they travel. */
export function lessonLine(cls: MentorClass, now: number): string {
  const at = nextLesson(cls.lessons, cls.timeZone, now);
  if (at === null) return "";
  const moment = (zone: string) => `${shortDay(at, zone)} at ${clockTime(at, zone)}`;
  const there = moment(cls.timeZone);
  const here = moment(deviceTimeZone());
  return there === here
    ? `Next lesson ${there}`
    : `Next lesson ${there} in ${cityOf(cls.timeZone)} (${here} for you)`;
}

/** "+1.8R", "-0.04R"; a number that rounds to nothing has no sign. */
export function rText(r: number, digits = 1): string {
  const rounded = Number(r.toFixed(digits));
  return `${rounded > 0 ? "+" : ""}${(rounded || 0).toFixed(digits)}R`;
}

/** Green and red mean money made and lost, and nothing else. */
export const resultColour = (n: number) =>
  n > 0 ? "text-profit" : n < 0 ? "text-loss" : "text-muted";

/** "EUR/USD, 5 trades", or "EUR/USD, one past chart, 1-hour candles" */
export const taskLine = (a: Pick<Assignment, "symbol" | "trades" | "chart">) =>
  a.chart
    ? `${marketName(a.symbol)}, one past chart, ${CHART_INTERVALS[a.chart.interval].name.replace(/s$/, "").replace(" ", "-")} candles`
    : `${marketName(a.symbol)}, ${a.trades} ${a.trades === 1 ? "trade" : "trades"}`;

/** "Next lesson Mon 21 Dec, 18:00", on the reader's own clock; null without fixed days. */
export function lessonWhen({ lessons, timeZone }: MentorClass, now: number): string | null {
  const at = nextLesson(lessons, timeZone, now);
  return at === null ? null : `Next lesson ${shortDay(at)}, ${clockTime(at)}`;
}
