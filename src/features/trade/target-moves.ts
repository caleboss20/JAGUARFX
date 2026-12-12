/**
 * Target moves: when you push your take-profit further away (or remove it)
 * during a trade. Recorded on the trade (paper-engine updatePosition) so the
 * journal and Mirror can tell the truth about it later: "price reached your
 * target, you moved it, and price turned". Pure: tested in target-moves.test.ts.
 */

/** One move of the take-profit: when, from where, to where (undefined = removed), and the price then. */
export type TargetMove = { at: number; from?: number; to?: number; price: number };

/**
 * Did the target move further from the entry (asking for more), or get
 * removed? Moving it closer (taking less) isn't counted: that's caution.
 */
export function targetMovedFurther(
  side: "buy" | "sell",
  from: number | undefined,
  to: number | undefined,
): boolean {
  if (from === undefined) return false; // adding a target where there was none
  if (to === undefined) return true; // removed: no limit on what you hope for
  return side === "buy" ? to > from + 1e-12 : to < from - 1e-12;
}

/**
 * How far price had come toward the target when you moved it, 0-1 (1 = at
 * the target). Undefined without a target.
 */
export function wayToTarget(
  side: "buy" | "sell",
  entry: number,
  target: number | undefined,
  price: number,
): number | undefined {
  if (target === undefined) return undefined;
  const full = side === "buy" ? target - entry : entry - target;
  if (!(full > 0)) return undefined;
  const done = side === "buy" ? price - entry : entry - price;
  return Math.max(0, Math.min(1, done / full));
}
