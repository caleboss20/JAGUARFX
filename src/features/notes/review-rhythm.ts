/**
 * The review rhythm: record daily, review weekly, reflect monthly, refine
 * your edge quarterly, look at your goals yearly. Each has a note template
 * (note-templates.ts) filled in with that period's numbers.
 *
 * A review is "done" when a note from its template was started in the
 * current period, "due" near the end of the period (or for the day, once
 * you've traded), and "later" otherwise. Jaguar reminds; it never forces.
 * Pure (review-rhythm.test.ts); the card is components/review-rhythm-card.tsx.
 */

export type RhythmKind = "daily" | "weekly" | "monthly" | "quarterly" | "yearly";

export type Rhythm = { kind: RhythmKind; name: string; hint: string };

export const RHYTHMS: Rhythm[] = [
  {
    kind: "daily",
    name: "Daily record",
    hint: "Two minutes after trading: what happened, how you felt",
  },
  { kind: "weekly", name: "Weekly review", hint: "This week's numbers, what went well, one focus" },
  {
    kind: "monthly",
    name: "Monthly reflection",
    hint: "The month's numbers and the pattern behind them",
  },
  {
    kind: "quarterly",
    name: "Refine your edge",
    hint: "Three months of trades: keep, change or drop setups",
  },
  {
    kind: "yearly",
    name: "Yearly review",
    hint: "The year's numbers against your goals, and next year's",
  },
];

const DAY = 86_400_000;
/** How many days before a period ends its review becomes due. */
const DUE_BEFORE_END_DAYS: Record<Exclude<RhythmKind, "daily">, number> = {
  weekly: 3, // from Friday
  monthly: 3,
  quarterly: 7,
  yearly: 17, // from mid-December
};

/** The period (local time) a review covers: [from, to). */
export function periodOf(kind: RhythmKind, now: number): { from: number; to: number } {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = d.getMonth();
  switch (kind) {
    case "daily": {
      const from = new Date(y, m, d.getDate()).getTime();
      return { from, to: new Date(y, m, d.getDate() + 1).getTime() };
    }
    case "weekly": {
      const from = new Date(y, m, d.getDate() - ((d.getDay() + 6) % 7)).getTime();
      return {
        from,
        to: new Date(
          new Date(from).getFullYear(),
          new Date(from).getMonth(),
          new Date(from).getDate() + 7,
        ).getTime(),
      };
    }
    case "monthly":
      return { from: new Date(y, m, 1).getTime(), to: new Date(y, m + 1, 1).getTime() };
    case "quarterly": {
      const q = Math.floor(m / 3) * 3;
      return { from: new Date(y, q, 1).getTime(), to: new Date(y, q + 3, 1).getTime() };
    }
    case "yearly":
      return { from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime() };
  }
}

export type RhythmStatus = "done" | "due" | "later";

/**
 * Where each review stands. `notes` are your notes (kind and when started);
 * `closedAt` the times your trades closed, so the daily record is due only
 * on days you traded.
 */
export function rhythmStatus(
  kind: RhythmKind,
  notes: { kind: string; createdAt: number }[],
  closedAt: number[],
  now: number,
): RhythmStatus {
  const { from, to } = periodOf(kind, now);
  if (notes.some((n) => n.kind === kind && n.createdAt >= from && n.createdAt < to)) return "done";
  if (kind === "daily") return closedAt.some((t) => t >= from && t < to) ? "due" : "later";
  return to - now <= DUE_BEFORE_END_DAYS[kind] * DAY ? "due" : "later";
}
