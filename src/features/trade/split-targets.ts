/**
 * Split take-profit: one trade, closed in parts. Each part closes when price
 * reaches its level and banks its profit; the rest runs to the final target
 * (or the stop). Optionally the stop moves to breakeven after the first part.
 * Pure helpers (split-targets.test.ts).
 */
export type SplitPlan = "none" | "half" | "thirds";
export const SPLIT_PREF = "jaguar-split-tp";
export const SPLIT_BE_PREF = "jaguar-split-be";

export const SPLIT_PLANS: { value: SplitPlan; label: string; hint: string }[] = [
  { value: "none", label: "One target", hint: "The whole trade closes at your take profit." },
  {
    value: "half",
    label: "Half at 1R",
    hint: "Half closes at 1R (what you risked); the rest runs to your target.",
  },
  {
    value: "thirds",
    label: "Thirds: 1R, 2R",
    hint: "A third at 1R, a third at 2R, the rest runs to your target.",
  },
];

export type Part = { price: number; share: number };

/**
 * The part levels for a trade: 1R (and 2R) from entry, in the trade's
 * direction. Levels at or past the final target are dropped (the target
 * itself closes what's left).
 */
export function splitParts(
  plan: SplitPlan,
  side: "buy" | "sell",
  entry: number,
  stop: number,
  target: number | undefined,
): Part[] {
  if (plan === "none") return [];
  const r = Math.abs(entry - stop);
  if (!(r > 0)) return [];
  const d = side === "buy" ? 1 : -1;
  const raw: Part[] =
    plan === "half"
      ? [{ price: entry + d * r, share: 0.5 }]
      : [
          { price: entry + d * r, share: 1 / 3 },
          { price: entry + d * 2 * r, share: 1 / 3 },
        ];
  return raw.filter((p) => target === undefined || (target - p.price) * d > 0);
}

/** Does this market price reach the part's level (longs sell at the bid, shorts buy at the ask)? */
export function partHit(side: "buy" | "sell", level: number, quote: { bid: number; ask: number }) {
  return side === "buy" ? quote.bid >= level : quote.ask <= level;
}
