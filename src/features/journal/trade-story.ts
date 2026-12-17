/**
 * "How the trade played out": Jaguar's own read of a closed trade, built from
 * the real candles between entry and exit (and a little after).
 *
 * Pure functions only (no React, no fetching), so every rule is unit-tested
 * in trade-story.test.ts. The journal page fetches the candles and renders
 * what these return.
 *
 * R-multiples: 1R = the money you stood to lose at your ORIGINAL stop.
 * +2R means you made twice what you risked; -1R means a full planned loss.
 */
import { quoteToUsd } from "@/features/market/symbols";

/** The parts of a closed trade the story needs. */
export type StoryTrade = {
  /** The market, so USD/CAD risk is counted in dollars like the P&L. */
  symbol?: string;
  /** Parts closed early (take profit in parts): the story says so instead of "take some profit". */
  parts?: { done?: unknown }[];
  side: "buy" | "sell";
  entry: number;
  exit: number;
  stopLoss: number;
  /** Stop when the trade opened (older trades may not have it). */
  initialStopLoss?: number;
  takeProfit?: number;
  /** The target when the trade opened; differs from takeProfit if you moved it. */
  initialTakeProfit?: number;
  /** Each time you moved the target further or removed it (trade/target-moves.ts). */
  targetMoves?: { at: number; from?: number; to?: number; price: number }[];
  size: number;
  pnl: number;
  openedAt: number;
  closedAt: number;
  reason: "take-profit" | "stop-loss" | "manual" | "stop-out" | "rule-break";
  /** Imported trades: 1R from the broker's own money. */
  riskUsd?: number;
};

/** A candle reduced to what the story needs (time = candle open, ms). */
export type Candle = { time: number; high: number; low: number };

export type Insight = { tone: "good" | "warn" | "info"; text: string };

const MINUTE = 60_000;
const dir = (t: StoryTrade) => (t.side === "buy" ? 1 : -1);

/** Price distance from entry to the original stop (what 1R is, per unit). */
export function riskPerUnit(t: StoryTrade): number {
  return Math.abs(t.entry - (t.initialStopLoss ?? t.stopLoss));
}

/** Dollars at risk when the trade opened (1R): size x stop distance, in dollars. */
export function riskUsd(t: StoryTrade): number {
  if (t.riskUsd !== undefined) return t.riskUsd;
  const usd = riskPerUnit(t) * t.size * quoteToUsd(t.symbol, t.initialStopLoss ?? t.stopLoss);
  return Number.isFinite(usd) ? usd : 0; // 0 = unknown: resultR shows 0, never NaN
}

/** Net result in R (after costs). 0 when the risk is unknown. */
export function resultR(t: StoryTrade): number {
  const risk = riskUsd(t);
  return risk > 0 ? t.pnl / risk : 0;
}

/** Planned reward-to-risk (e.g. 2 for a 1:2 trade), or undefined without a target. */
export function plannedRR(t: StoryTrade): number | undefined {
  const risk = riskPerUnit(t);
  if (t.takeProfit === undefined || risk <= 0) return undefined;
  return Math.abs(t.takeProfit - t.entry) / risk;
}

/**
 * Why a trade closed in parts made less (or more) R than planned, in plain
 * words, for the review's numbers: "Target hit" says how the last part ended,
 * while the R counts every part. Null when there's nothing to explain.
 */
export function partsRNote(t: StoryTrade): string | null {
  if (!(t.parts ?? []).some((p) => p.done)) return null;
  const rr = plannedRR(t);
  if (rr === undefined) return null;
  const r = resultR(t);
  // Rounded as shown on screen: equal numbers need no explanation.
  if (r.toFixed(2) === rr.toFixed(2)) return null;
  const planned = `${rr.toFixed(2)}R was the plan if all of it reached the target.`;
  return r < rr
    ? `${planned} Part of it closed earlier, at a smaller profit, so the whole trade made ${r.toFixed(2)}R.`
    : `${planned} Part of it closed beyond the target, so the whole trade made ${r.toFixed(2)}R.`;
}

export type Excursions = {
  /** Furthest price went in your favour while the trade was open, in R (>= 0). */
  bestR: number;
  /** Furthest price went against you while open, in R (<= 0). */
  worstR: number;
  /** After you closed: did price go on to reach your target / your stop? */
  targetHitAfter: boolean;
  stopHitAfter: boolean;
  /** While the trade was open, price reached the target you first set (useful when you moved it). */
  originalTargetReached?: boolean;
};

/**
 * Best and worst moves during the trade, from the candles. Candles that only
 * partly overlap the trade still count (their high / low may be slightly
 * outside the trade's time), which is fine for a review.
 */
export function excursions(t: StoryTrade, candles: Candle[], barMs: number): Excursions {
  const risk = riskPerUnit(t);
  const d = dir(t);
  let best = 0;
  let worst = 0;
  let targetHitAfter = false;
  let stopHitAfter = false;
  let originalTargetReached = false;
  const stop = t.initialStopLoss ?? t.stopLoss;
  const firstTarget = t.initialTakeProfit;

  for (const c of candles) {
    const end = c.time + barMs;
    const during = end > t.openedAt && c.time <= t.closedAt;
    const after = c.time > t.closedAt;
    // In trade direction: for a buy, the high is the good side.
    const good = d === 1 ? c.high : c.low;
    const bad = d === 1 ? c.low : c.high;
    if (during && risk > 0) {
      best = Math.max(best, (d * (good - t.entry)) / risk);
      worst = Math.min(worst, (d * (bad - t.entry)) / risk);
      if (firstTarget !== undefined && d * (good - firstTarget) >= 0) originalTargetReached = true;
    }
    if (after) {
      if (t.takeProfit !== undefined && d * (good - t.takeProfit) >= 0) targetHitAfter = true;
      if (d * (bad - stop) <= 0) stopHitAfter = true;
    }
  }
  return { bestR: best, worstR: worst, targetHitAfter, stopHitAfter, originalTargetReached };
}

/** Trading session by UTC hour, in plain words. */
export function sessionAt(ms: number): string {
  const h = new Date(ms).getUTCHours();
  if (h < 7) return "Asia";
  if (h < 12) return "London";
  if (h < 16) return "London + New York";
  if (h < 21) return "New York";
  return "After New York";
}

/** "41 min", "2 h 5 min", "3 days". */
export function formatDuration(ms: number): string {
  const min = Math.max(0, Math.round(ms / MINUTE));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  return `${Math.round(h / 24)} days`;
}

const r = (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(1)}R`;

/**
 * A move of at least this many R that you kept less than half of is called
 * out plainly as profit handed back.
 */
const GAVE_BACK_R = 2;

/** The target ended further away than where it started, or was removed. */
export function targetWasMoved(t: StoryTrade): boolean {
  if ((t.targetMoves ?? []).length) return true;
  const first = t.initialTakeProfit;
  if (first === undefined) return false;
  if (t.takeProfit === undefined) return true;
  return t.side === "buy" ? t.takeProfit > first + 1e-12 : t.takeProfit < first - 1e-12;
}

/** What the target you first set would have paid, in R (before costs). */
export function firstTargetR(t: StoryTrade): number | undefined {
  const risk = riskPerUnit(t);
  if (t.initialTakeProfit === undefined || !(risk > 0)) return undefined;
  return Math.abs(t.initialTakeProfit - t.entry) / risk;
}

/**
 * The truth about a moved target, without softening it: price reached the
 * target you set, you asked for more, and it cost you. Also says when moving
 * it paid (once is luck; Mirror counts it over many trades).
 */
function movedTarget(t: StoryTrade, ex: Excursions): Insight | undefined {
  if (!targetWasMoved(t)) return undefined;
  const planR = firstTargetR(t);
  const res = resultR(t);
  const first = t.initialTakeProfit;
  const to = t.targetMoves?.at(-1)?.to ?? t.takeProfit;
  const price = (n: number) => n.toLocaleString("en-US");
  const where = to === undefined ? "removed it" : `moved it to ${price(to)}`;
  const firstAt = first !== undefined ? ` at ${price(first)}` : "";
  const times = (t.targetMoves ?? []).length;
  const often = times > 1 ? ` (${times} times)` : "";
  const risk = riskUsd(t);
  if (ex.originalTargetReached && planR !== undefined && res < planR - 0.05) {
    const lost =
      risk > 0
        ? ` That is about $${((planR - res) * risk).toFixed(2)} less than your own plan would have paid.`
        : "";
    return {
      tone: "warn",
      text: `Price reached your target${firstAt} (${r(planR)}). Instead of taking it, you ${where}${often}, and price turned: you kept ${r(res)}.${lost} Moving a target once price gets there is hoping, not planning. Next time take the target, or close most of it there and let only a small part run with the stop moved into profit.`,
    };
  }
  if (t.reason === "take-profit" && planR !== undefined && res > planR) {
    return {
      tone: "info",
      text: `You moved your target further${often} and price reached the new one: ${r(res)} instead of ${r(planR)}. It paid this time. Once is luck: Mirror shows whether moving targets pays across all your trades.`,
    };
  }
  return {
    tone: "info",
    text: `You moved your target further during the trade${often}, from${firstAt || " your first target"} to ${to === undefined ? "no target at all" : price(to)}. Decide your target before entering, and change it only for a reason you wrote down.`,
  };
}

/**
 * The read itself: a few short, plain-English lessons, most important first.
 * Written for beginners: say what happened, then what to try next time.
 */
export function tradeStory(t: StoryTrade, ex: Excursions): Insight[] {
  const out: Insight[] = [];
  const res = resultR(t);
  const minutes = (t.closedAt - t.openedAt) / MINUTE;

  // The truth first: a moved target is the biggest lesson when it cost money.
  const moved = movedTarget(t, ex);
  if (moved) out.push(moved);
  const gaveBack = ex.bestR - res;

  if (t.reason === "rule-break") {
    out.push({
      tone: "warn",
      text: "A challenge loss limit was broken (open trades count), so the firm closed every trade and the challenge ended. Size each trade so even its stop can't reach your daily limit.",
    });
  } else if (t.reason === "stop-out") {
    out.push({
      tone: "warn",
      text: "This trade was closed by a stop out: your losses had used up most of the margin holding your trades, so it was closed for you, like a real broker would. A smaller size or a closer stop keeps your margin level safe.",
    });
  } else if (t.reason === "take-profit") {
    out.push({
      tone: "good",
      text: `Your target was hit for ${r(res)}. The plan worked as written.`,
    });
  } else if (t.reason === "stop-loss") {
    const bankedParts = (t.parts ?? []).some((p) => p.done);
    if (bankedParts && ex.bestR >= GAVE_BACK_R && res < ex.bestR / 2) {
      // Banking a part helped, but the honest headline is what was handed back.
      out.push({
        tone: "warn",
        text: `Price went ${r(ex.bestR)} your way and you kept ${r(res)}: you gave back ${gaveBack.toFixed(1)}R. Banking a part on the way stopped this from being a loss, but most of the move went back to the market. Next time, move your stop to lock in profit once price is well past +1R.`,
      });
    } else if (ex.bestR >= 1 && bankedParts) {
      out.push({
        tone: "good",
        text: `Price went ${r(ex.bestR)} your way before turning back. You banked part of it on the way, so the stop only took the rest: that's the point of closing in parts.`,
      });
    } else if (ex.bestR >= 1) {
      out.push({
        tone: "warn",
        text: `Price went ${r(ex.bestR)} your way before turning back to your stop. Taking some profit, or moving your stop to entry at +1R, would have protected this trade.`,
      });
    } else if (minutes < 5) {
      out.push({
        tone: "warn",
        text: `Your stop was hit after ${Math.max(1, Math.round(minutes))} min. Price may just have been moving normally: a slightly wider stop (with a smaller size, so the same $ risk) gives a trade room to breathe.`,
      });
    } else {
      out.push({
        tone: "info",
        text: `Price never really moved your way (best ${r(ex.bestR)}). The setup didn't work this time. That is a normal loss if you followed your plan.`,
      });
    }
    if (ex.targetHitAfter) {
      out.push({
        tone: "info",
        text: "After stopping you out, price went on to reach your target. Your idea was right but the timing or stop was off: look at where the stop sat on the chart.",
      });
    }
  } else {
    // Closed by hand
    if (res > 0 && ex.targetHitAfter) {
      out.push({
        tone: "warn",
        text: `You closed early at ${r(res)}, and price went on to reach your target. Next time, decide before entering when you would close early, and stick to it.`,
      });
    } else if (res > 0) {
      out.push({
        tone: "good",
        text: `You took ${r(res)} by closing by hand, before price turned.`,
      });
    } else if (ex.targetHitAfter && !ex.stopHitAfter) {
      out.push({
        tone: "warn",
        text: `You closed at a loss (${r(res)}), but price later reached your target without hitting your stop. Let your stop do its job.`,
      });
    } else {
      out.push({
        tone: "info",
        text: `You cut the loss at ${r(res)}, before your stop. You lost less than planned.`,
      });
    }
  }

  const rr = plannedRR(t);
  if (rr !== undefined && rr < 1) {
    out.push({
      tone: "warn",
      text: `Your target was smaller than your risk (1:${rr.toFixed(1)}). Aim for at least 1:1.5, so your wins can pay for your losses.`,
    });
  }
  if (t.takeProfit === undefined) {
    out.push({
      tone: "info",
      text: "There was no take profit. Setting one before you enter keeps emotions out of the exit.",
    });
  }
  return out;
}
