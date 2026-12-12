/**
 * The trade journal's own data, saved in this browser (localStorage):
 *
 *   - captures: what the chart looked like when each trade OPENED (your
 *     drawings at that moment). Taken automatically by the paper engine, so
 *     the journal can show and replay the trade exactly as you saw it.
 *   - reviews:  your answers about each closed trade (plan followed, setup
 *     grade, feelings, notes...), saved as you type.
 *
 * Both are keyed by the trade id (a position keeps its id when it closes).
 * The trades themselves live in the paper engine's history (ClosedTrade).
 */
import { asList, parseStored } from "@/lib/stored";
import { useSyncExternalStore } from "react";
import { getDrawings, type Drawing } from "@/features/trade/drawings-store";
import { planSnapshot, type PlanSnapshot } from "@/features/plan/plan-store";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Capture = {
  /** When the capture was taken (ms). */
  at: number;
  /** A copy of the market's drawings at entry. */
  drawings: Drawing[];
  /** Drawings you added while the trade was open (saved when it closed). */
  duringTrade?: Drawing[];
  /** The plan that was active when you entered, and how many of its boxes you ticked. */
  plan?: PlanSnapshot;
};

/** Everything you drew for a trade: what was there at entry, plus what you added while in it. */
export function tradeDrawings(c: Capture | undefined): Drawing[] {
  return c ? [...c.drawings, ...(c.duringTrade ?? [])] : [];
}

export type SetupGrade = "A+" | "A" | "B" | "C";
export type Execution = "Great" | "Good" | "Okay" | "Poor";

export type Review = {
  followedPlan?: boolean;
  /** Did what you wrote in "I'm wrong if..." happen? */
  wrongIfHappened?: boolean;
  /** Which of your plans (Strategy) you meant to follow. "none" = no plan. */
  planId?: string;
  setup?: SetupGrade;
  execution?: Execution;
  /** Why you took the trade (chips). */
  reasons: string[];
  /** What went wrong (chips). "None" counts as answered. */
  mistakes: string[];
  feelingIn?: string;
  feelingOut?: string;
  /** How you managed it: partials, moving the stop... */
  management: string;
  note: string;
  /** Answers to the reflection questions, by question. */
  reflections?: Record<string, string>;
  updatedAt?: number;
};

/**
 * Three questions to think the trade through (no AI): picked from how it
 * ended and what went wrong, like a coach would ask.
 */
export function reflectionQuestions(pnl: number, mistakes: string[]): string[] {
  const real = mistakes.filter((m) => m !== "None");
  const q: string[] = [];
  if (pnl < 0) {
    q.push("Was this loss part of your plan (stop hit as planned), or a mistake?");
    q.push("What did the chart show before you entered that you could check next time?");
  } else {
    q.push("Did this win come from your plan, or from luck?");
    q.push("Could you repeat this trade exactly? What would you look for?");
  }
  q.push(
    real.length
      ? `What happened just before "${real[0]}"? How did you feel?`
      : "What is one thing you'll do the same way next time?",
  );
  return q;
}

/** Feelings to pick from (journal review and the pop-up after a trade closes). */
export const FEELINGS = [
  "😌 Calm",
  "💪 Confident",
  "🤩 Excited",
  "😬 Nervous",
  "🤑 Greedy",
  "😨 Afraid",
  "😤 Frustrated",
  "🥱 Bored",
];

export const EMPTY_REVIEW: Review = { reasons: [], mistakes: [], management: "", note: "" };

const SETUPS = new Set(["A+", "A", "B", "C"]);
const EXECUTIONS = new Set(["Great", "Good", "Okay", "Poor"]);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const words = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/**
 * A saved review with anything damaged put back to empty (a list that isn't
 * a list, a note that isn't text), so one bad value never breaks the
 * journal. Answers that are fine are all kept.
 */
export function cleanReview(raw: unknown): Review {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const reflections =
    r.reflections && typeof r.reflections === "object" && !Array.isArray(r.reflections)
      ? Object.fromEntries(
          Object.entries(r.reflections).filter(
            (e): e is [string, string] => typeof e[1] === "string",
          ),
        )
      : undefined;
  return {
    followedPlan: typeof r.followedPlan === "boolean" ? r.followedPlan : undefined,
    wrongIfHappened: typeof r.wrongIfHappened === "boolean" ? r.wrongIfHappened : undefined,
    planId: typeof r.planId === "string" ? r.planId : undefined,
    setup: SETUPS.has(text(r.setup)) ? (r.setup as SetupGrade) : undefined,
    execution: EXECUTIONS.has(text(r.execution)) ? (r.execution as Execution) : undefined,
    reasons: words(r.reasons),
    mistakes: words(r.mistakes),
    feelingIn: typeof r.feelingIn === "string" ? r.feelingIn : undefined,
    feelingOut: typeof r.feelingOut === "string" ? r.feelingOut : undefined,
    management: text(r.management),
    note: text(r.note),
    reflections,
    updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : undefined,
  };
}

/** Every saved review, cleaned (see cleanReview). */
export function cleanReviews(value: unknown): Record<string, Review> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([id, r]) => [id, cleanReview(r)]));
}

/** The questions counted for "x of 7 answered". */
export function reviewProgress(r: Review): { done: number; total: number } {
  const answered = [
    r.followedPlan !== undefined,
    r.setup !== undefined,
    r.execution !== undefined,
    r.reasons.length > 0,
    r.mistakes.length > 0,
    r.feelingIn !== undefined,
    r.note.trim().length > 0,
  ];
  return { done: answered.filter(Boolean).length, total: answered.length };
}

// ---------------------------------------------------------------------------
// Storage (one JSON blob per kind; small, so simple is fine)
// ---------------------------------------------------------------------------

const CAPTURES_KEY = "jaguar-journal-captures-v1";
const REVIEWS_KEY = "jaguar-journal-reviews-v1";
const MAX_CAPTURES = 500; // oldest are dropped first

const listeners = new Set<() => void>();
const memory = new Map<string, string>(); // fallback when storage is blocked
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, fallback: T, clean?: (value: T) => T): T {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    raw = memory.get(key) ?? null;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T; // stable snapshot for React
  let value: T = fallback;
  try {
    value = parseStored(raw, fallback);
    if (Array.isArray(value)) value = asList(value) as T;
    if (clean) value = clean(value);
  } catch {
    value = fallback;
  }
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  try {
    localStorage.setItem(key, raw);
  } catch {
    memory.set(key, raw);
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Other tabs (e.g. the Trade page) change the journal too.
  const onStorage = (e: StorageEvent) => {
    if (e.key === CAPTURES_KEY || e.key === REVIEWS_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

type Captures = Record<string, Capture>;
type Reviews = Record<string, Review>;
const NO_CAPTURES: Captures = {};
const NO_REVIEWS: Reviews = {};

// ---------------------------------------------------------------------------
// Captures
// ---------------------------------------------------------------------------

/** Called by the paper engine when a position opens: keep a copy of the chart's drawings. */
export function captureEntry(tradeId: string, symbol: string, plan = planSnapshot()) {
  const all = { ...read<Captures>(CAPTURES_KEY, NO_CAPTURES) };
  all[tradeId] = { at: Date.now(), drawings: getDrawings(symbol), plan };
  const ids = Object.keys(all);
  if (ids.length > MAX_CAPTURES) {
    ids
      .sort((a, b) => all[a].at - all[b].at)
      .slice(0, ids.length - MAX_CAPTURES)
      .forEach((id) => delete all[id]);
  }
  write(CAPTURES_KEY, all);
}

/**
 * Called by the paper engine when a position closes: add the drawings you made
 * while the trade was open (zones, lines... drawn after entry).
 */
export function captureExit(tradeId: string, symbol: string) {
  const all = read<Captures>(CAPTURES_KEY, NO_CAPTURES);
  const capture = all[tradeId];
  if (!capture) return;
  const atEntry = new Set(capture.drawings.map((d) => d.id));
  const added = getDrawings(symbol).filter((d) => !atEntry.has(d.id));
  write(CAPTURES_KEY, { ...all, [tradeId]: { ...capture, duringTrade: added } });
}

/** Every capture, by trade id (for plan stats). */
export function useCaptures(): Readonly<Record<string, Capture>> {
  return useSyncExternalStore(
    subscribe,
    () => read<Captures>(CAPTURES_KEY, NO_CAPTURES),
    () => NO_CAPTURES,
  );
}

export function useCapture(tradeId: string): Capture | undefined {
  const all = useSyncExternalStore(
    subscribe,
    () => read<Captures>(CAPTURES_KEY, NO_CAPTURES),
    () => NO_CAPTURES,
  );
  return all[tradeId];
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export function useReviews(): Reviews {
  return useSyncExternalStore(
    subscribe,
    () => read<Reviews>(REVIEWS_KEY, NO_REVIEWS, cleanReviews),
    () => NO_REVIEWS,
  );
}

/** Merge changes into a trade's review (saved immediately). */
export function updateReview(tradeId: string, patch: Partial<Review>) {
  const all = read<Reviews>(REVIEWS_KEY, NO_REVIEWS, cleanReviews);
  const next = { ...EMPTY_REVIEW, ...all[tradeId], ...patch, updatedAt: Date.now() };
  write(REVIEWS_KEY, { ...all, [tradeId]: next });
}
