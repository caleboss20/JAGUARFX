/**
 * The morning hype: when you've been showing up day after day, the first
 * visit of a new day opens with a short, friendly push to keep going.
 *
 * The founder asked for this one to be playful ("Yo Caleb, your friends are
 * out there chilling, keep grinding"), unlike the calm win cards. It's still
 * a choice: one click turns it off for good (Settings turns it back on).
 */
import { dayKey } from "@/features/journal/journal-stats";

/** Days in a row before Jaguar starts cheering. */
export const HYPE_FROM = 2;

export const HYPE_PREF = "jaguar-hype";
export const HYPE_SEEN = "jaguar-hype-seen";

/** Show it now? Once a day, only on a streak, never when switched off. */
export function shouldHype(o: {
  streak: number;
  now: number;
  /** Day key it was last shown, or "" never. */
  seen: string;
  off: boolean;
}): boolean {
  return !o.off && o.streak >= HYPE_FROM && o.seen !== dayKey(o.now);
}

type Line = (name: string, days: number) => string;

/** By streak length: a few days, a week-ish, two weeks, a month and up. */
const LINES: { from: number; lines: Line[] }[] = [
  {
    from: 2,
    lines: [
      (n, d) =>
        `Yo ${n}, ${d} days in a row. Most people quit after one. You came back. Keep going.`,
      (n, d) => `${n}! Day ${d}. Your friends are out there chilling. You're here. Keep grinding.`,
      (n, d) => `Look who's back. ${d} days straight, ${n}. That's how it starts.`,
      (n) => `${n}, you showed up again. That's the whole secret. Let's get it.`,
      (n) => `Your greatest investment is the person you become, ${n}. Don't quit.`,
      (n, d) => `${d} days in, ${n}. Small steps every day beat big plans you never start.`,
    ],
  },
  {
    from: 5,
    lines: [
      (n, d) =>
        `${d} days in a row, ${n}. Everyone's scrolling, you're studying charts. Keep grinding, bro.`,
      (n, d) =>
        `Yo ${n}, ${d}-day streak! Consistency is the edge nobody wants to work for. You do.`,
      (n, d) =>
        `${n}, ${d} days and counting. The market rewards people who keep showing up. Like you.`,
      (n) => `Back again, ${n}? Of course you are. Patient like a jaguar. Keep going.`,
      (n, d) =>
        `${d} days, ${n}. Your greatest investment isn't a coin, it's the person you become. Don't quit.`,
    ],
  },
  {
    from: 10,
    lines: [
      (n, d) =>
        `${d} days straight, ${n}. Your friends are out there chilling and you're building a skill. Respect.`,
      (n, d) =>
        `Yo ${n}! Double digits: ${d} days in a row. This is what serious traders do. Keep it up.`,
      (n, d) => `${n}, ${d} days. Most beginners never get here. You're not most beginners.`,
      (n) =>
        `Your greatest investment is the person you become, ${n}. Look at you becoming that person. Don't quit.`,
    ],
  },
  {
    from: 30,
    lines: [
      (n, d) =>
        `${d} days, ${n}. A whole month of showing up. You're not trying anymore, you're a trader. Keep grinding.`,
      (n, d) =>
        `Yo ${n}, ${d}-day streak. Legends are built on boring days like this one. Let's go.`,
      (n, d) =>
        `${d} days, ${n}. The money will follow the trader you're becoming. Don't quit now.`,
    ],
  },
];

/** Today's line: the same all day, a different one tomorrow. */
export function hypeLine(name: string, days: number, now: number): string {
  const tier = [...LINES].reverse().find((t) => days >= t.from) ?? LINES[0];
  const key = dayKey(now);
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return tier.lines[hash % tier.lines.length](firstName(name), days);
}

/** "Caleb Mensah" -> "Caleb"; nothing usable -> "trader". */
export function firstName(name: string | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first && !first.includes("@") ? first.slice(0, 24) : "trader";
}
