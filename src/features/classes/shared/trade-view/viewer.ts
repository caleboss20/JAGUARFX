/**
 * Who is looking at a trade screen: the mentor, about a student's trade, or the
 * student, about their own (the founder, 19 Dec 2026: both see the exact rules
 * broken and how the chart was). The screen is the same; only these words change.
 */
export type Viewer = "mentor" | "student";

export const VIEW_WORDS = {
  mentor: {
    rules: "Your rules",
    set: "You set",
    follows: "Follows your rules",
    wrote: "What they wrote before it",
    back: "Back to the student",
    all: "All their trades",
    allLong: "All their trades in this class",
  },
  student: {
    rules: "Your mentor's rules",
    set: "Your mentor set",
    follows: "Follows your mentor's rules",
    wrote: "What you wrote before it",
    back: "Back to your class",
    all: "All your trades",
    allLong: "All your trades in this class",
  },
} as const satisfies Record<Viewer, Record<string, string>>;
