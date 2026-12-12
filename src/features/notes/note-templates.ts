/**
 * Ready-made notes. The review templates come FILLED IN with your own numbers
 * from the journal (trades, win rate, R, plan-follow rate, top mistakes,
 * best and worst market), so you spend your time thinking, not counting.
 * Pure functions: unit-tested in note-templates.test.ts.
 */
import { resultR, type StoryTrade } from "@/features/journal/trade-story";
import { periodOf } from "./review-rhythm";

export type NoteTrade = StoryTrade & { id: string; symbol: string; closedAt: number };
export type NoteReview = { followedPlan?: boolean; mistakes: string[] };

export type NoteTemplate = {
  kind: string;
  name: string;
  /** One line on what it's for (shown on the card). */
  hint: string;
};

export const NOTE_TEMPLATES: NoteTemplate[] = [
  { kind: "prep", name: "Before I trade today", hint: "Two minutes of prep: news, levels, mood" },
  { kind: "idea", name: "Trade idea", hint: "A setup you're watching, before you take it" },
  { kind: "lesson", name: "Lesson learned", hint: "Something a trade taught you, so you keep it" },
  { kind: "daily", name: "Daily record", hint: "Today's trades and how you felt, filled in" },
  { kind: "weekly", name: "Weekly review", hint: "This week's numbers, filled in for you" },
  { kind: "monthly", name: "Monthly review", hint: "This month's numbers, filled in for you" },
  {
    kind: "quarterly",
    name: "Refine your edge",
    hint: "Three months of numbers: keep, change or drop",
  },
  { kind: "yearly", name: "Yearly review", hint: "The year against your goals, filled in for you" },
  { kind: "blank", name: "Blank note", hint: "Start from an empty page" },
];

const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
const money = (n: number) => `${sign(n)}$${Math.abs(n).toFixed(2)}`;
const r = (n: number) => `${sign(n)}${Math.abs(n).toFixed(2)}R`;

/** "Your numbers" lines for the trades closed between `from` and `to` (ms). */
export function periodNumbers(
  trades: NoteTrade[],
  reviews: Record<string, NoteReview>,
  from: number,
  to: number,
  name: (symbol: string) => string = (s) => s,
): string {
  const ts = trades.filter((t) => t.closedAt >= from && t.closedAt < to);
  if (ts.length === 0) return "- No closed trades in this period yet.";

  const wins = ts.filter((t) => t.pnl > 0);
  const total = ts.reduce((a, t) => a + t.pnl, 0);
  const rs = ts.map(resultR);
  const reviewed = ts.map((t) => reviews[t.id]).filter((x) => x?.followedPlan !== undefined);
  const followed = reviewed.filter((x) => x!.followedPlan).length;

  // Mistakes you ticked in your reviews, most common first ("None" doesn't count).
  const mistakes = new Map<string, number>();
  for (const t of ts)
    for (const m of reviews[t.id]?.mistakes ?? [])
      if (m !== "None") mistakes.set(m, (mistakes.get(m) ?? 0) + 1);
  const top = [...mistakes].sort((a, b) => b[1] - a[1]).slice(0, 2);

  // Result per market.
  const markets = new Map<string, number>();
  for (const t of ts) markets.set(t.symbol, (markets.get(t.symbol) ?? 0) + t.pnl);
  const ranked = [...markets].sort((a, b) => b[1] - a[1]);

  const lines = [
    `- Trades: ${ts.length} (${wins.length} won, ${ts.length - wins.length} lost)`,
    `- Win rate: ${Math.round((wins.length / ts.length) * 100)}%`,
    `- Result: ${money(total)}`,
    `- Average per trade: ${r(rs.reduce((a, b) => a + b, 0) / rs.length)}`,
    `- Best trade: ${r(Math.max(...rs))} · Worst trade: ${r(Math.min(...rs))}`,
    reviewed.length
      ? `- Followed my plan: ${Math.round((followed / reviewed.length) * 100)}% of reviewed trades`
      : "- Followed my plan: review your trades in the journal to see this",
    top.length ? `- Most common mistakes: ${top.map(([m, n]) => `${m} (${n}×)`).join(", ")}` : "",
    ranked.length > 1
      ? `- Best market: ${name(ranked[0][0])} · Worst market: ${name(ranked.at(-1)![0])}`
      : `- Market: ${name(ranked[0][0])}`,
  ];
  return lines.filter(Boolean).join("\n");
}

/** Monday 00:00 (local) of the week containing `now`. */
export function weekStart(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Title and text for a new note from a template. */
export function fromTemplate(
  kind: string,
  now: number,
  trades: NoteTrade[],
  reviews: Record<string, NoteReview>,
  name?: (symbol: string) => string,
): { title: string; body: string; kind: string } {
  const day = new Date(now).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  switch (kind) {
    case "prep":
      return {
        kind,
        title: `Before I trade · ${day}`,
        body: [
          "## How I feel",
          "- Mood (calm, tired, rushed?):",
          "- Am I trading to win back a loss? If yes, I don't trade today.",
          "",
          "## News today",
          "- Big news and its time (check the economic calendar):",
          "",
          "## Markets I'm watching",
          "- Market, the direction I expect, and the price that would prove me wrong:",
          "",
          "## Before my first trade",
          "[ ] I've read my plan",
          "[ ] I know my risk per trade",
          "[ ] I'll stop after my daily loss limit",
        ].join("\n"),
      };
    case "idea":
      return {
        kind,
        title: `Trade idea · ${day}`,
        body: [
          "## Market and direction",
          "- ",
          "",
          "## Why this setup",
          "- What I see on the chart:",
          "",
          "## The numbers",
          "- Entry:",
          "- Stop loss (where I'm wrong):",
          "- Take profit:",
          "",
          "## What would cancel it",
          "- ",
        ].join("\n"),
      };
    case "lesson":
      return {
        kind,
        title: `Lesson · ${day}`,
        body: [
          "## What happened",
          "- ",
          "",
          "## What I learned",
          "- ",
          "",
          "## What I'll do next time",
          "- ",
        ].join("\n"),
      };
    case "daily": {
      const { from, to } = periodOf("daily", now);
      return {
        kind,
        title: `Daily record · ${day}`,
        body: [
          "## Today's numbers (filled in from the journal)",
          periodNumbers(trades, reviews, from, to, name),
          "",
          "## How I felt",
          "- Before trading:",
          "- After trading:",
          "",
          "## Did I follow my plan?",
          "- ",
          "",
          "## One thing for tomorrow",
          "- ",
        ].join("\n"),
      };
    }
    case "weekly":
    case "monthly": {
      const weekly = kind === "weekly";
      const d = new Date(now);
      const { from, to } = periodOf(weekly ? "weekly" : "monthly", now);
      const label = weekly
        ? `Week of ${new Date(from).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
        : d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
      return {
        kind,
        title: `${weekly ? "Weekly" : "Monthly"} review · ${label}`,
        body: [
          "## My numbers (filled in from the journal)",
          periodNumbers(trades, reviews, from, to, name),
          "",
          "## What went well",
          "- ",
          "",
          "## Where I slipped, and the fix",
          "- ",
          "",
          `## One thing to focus on next ${weekly ? "week" : "month"}`,
          "- ",
        ].join("\n"),
      };
    }
    case "quarterly": {
      const { from, to } = periodOf("quarterly", now);
      const q = Math.floor(new Date(from).getMonth() / 3) + 1;
      return {
        kind,
        title: `Refine my edge · Q${q} ${new Date(from).getFullYear()}`,
        body: [
          "## Three months of numbers (filled in from the journal)",
          periodNumbers(trades, reviews, from, to, name),
          "",
          "## My setups: keep, change or drop",
          "- Setup that works (keep):",
          "- Setup that needs a change, and what:",
          "- Setup to drop:",
          "",
          "## Markets and sessions",
          "- Where I make money (Reports shows it):",
          "- Where I lose it:",
          "",
          "## My rules",
          "- A rule to add or change in my plan:",
        ].join("\n"),
      };
    }
    case "yearly": {
      const { from, to } = periodOf("yearly", now);
      const year = new Date(from).getFullYear();
      return {
        kind,
        title: `Yearly review · ${year}`,
        body: [
          `## ${year} in numbers (filled in from the journal)`,
          periodNumbers(trades, reviews, from, to, name),
          "",
          "## My goals",
          "- What I set out to do (Dashboard > Goals):",
          "- What I reached, and what I didn't:",
          "",
          "## The biggest lesson of the year",
          "- ",
          "",
          `## Goals for ${year + 1}`,
          "- Money goal:",
          "- Habit goal (plan, journal, risk):",
        ].join("\n"),
      };
    }
    default:
      return { kind: "blank", title: "", body: "" };
  }
}
