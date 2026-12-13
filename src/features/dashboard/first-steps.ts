/**
 * The first three steps for a new account, shown on the Dashboard until
 * they're done (components/first-steps-card.tsx):
 *
 *   1. plan     set your plan and guardrails (Strategy)
 *   2. trade    place a practice trade with a stop loss (Trade)
 *   3. review   look back at it in the Journal
 *
 * Each step ticks itself off from what you actually did, never from a click
 * on the card. Once all three are done the card goes away for good, and a
 * trader who already has data never sees it. Pure, tested in first-steps.test.ts.
 */

export type FirstStepId = "plan" | "trade" | "review";

export type FirstStep = {
  id: FirstStepId;
  title: string;
  /** Why it matters, in one plain line. */
  why: string;
  href: string;
  /** The link's words. */
  action: string;
};

export const FIRST_STEPS: FirstStep[] = [
  {
    id: "plan",
    title: "Set your plan and guardrails",
    why: "Decide how much you risk and when you stop, before the market decides for you.",
    href: "/plan",
    action: "Open Strategy",
  },
  {
    id: "trade",
    title: "Place a practice trade with a stop loss",
    why: "No real money. The stop is the habit that keeps a bad trade small.",
    href: "/trade",
    action: "Open Trade",
  },
  {
    id: "review",
    title: "Review that trade in the Journal",
    why: "Did you follow your plan? One honest answer teaches more than ten trades.",
    href: "/journal",
    action: "Open Journal",
  },
];

/** Saved as "" (showing), "hidden" (you closed it) or "done" (all three done). */
export const FIRST_STEPS_PREF = "jaguar-first-steps";

type TradeLike = { stopLoss?: number; initialStopLoss?: number; imported?: unknown };
type ReviewLike = {
  followedPlan?: boolean;
  setup?: unknown;
  reasons?: unknown[];
  mistakes?: unknown[];
  note?: string;
};

/** A trade you placed here with a stop loss (imported history doesn't count). */
function tradedWithStop(t: TradeLike): boolean {
  const stop = t.initialStopLoss ?? t.stopLoss;
  return !t.imported && typeof stop === "number" && stop > 0;
}

/** A review with at least one real answer in it. */
function reviewed(r: ReviewLike | undefined): boolean {
  if (!r) return false;
  return (
    r.followedPlan !== undefined ||
    !!r.setup ||
    (r.reasons?.length ?? 0) > 0 ||
    (r.mistakes?.length ?? 0) > 0 ||
    !!r.note?.trim()
  );
}

export function firstStepsDone(input: {
  plans: unknown[];
  trades: TradeLike[];
  reviews: Record<string, ReviewLike | undefined>;
}): Record<FirstStepId, boolean> {
  return {
    plan: input.plans.length > 0,
    trade: input.trades.some(tradedWithStop),
    review: Object.values(input.reviews).some(reviewed),
  };
}
