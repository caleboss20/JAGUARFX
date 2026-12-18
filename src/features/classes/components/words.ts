/** Small bits of wording the class screens share. */
import type { MentorClass } from "../class-rules";
import { cityOf, deviceTimeZone, nextLesson } from "../class-time";

/** "Fri, 18 Dec", on this device's calendar or the class's. */
export const shortDay = (t: number, timeZone?: string) =>
  new Date(t).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });

/** "18:00", on this device's clock or the class's. */
export const clockTime = (t: number, timeZone?: string) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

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

/** "+1.8R", "-0.04R" */
export const rText = (r: number, digits = 1) => `${r > 0 ? "+" : ""}${r.toFixed(digits)}R`;

/** Green and red mean money made and lost, and nothing else. */
export const resultColour = (n: number) =>
  n > 0 ? "text-profit" : n < 0 ? "text-loss" : "text-muted";
