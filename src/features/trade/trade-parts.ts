/**
 * A trade closed in parts, told step by step. A closed trade keeps every part
 * that closed early (paper-engine.ts: `parts[].done`) and one total result.
 * This turns that into the story a trader wants to read:
 *
 *   Part 1  half at 1R      47,050.00   0.05 BTC   +$12.40
 *   Part 2  25% by hand     47,120.00   0.025 BTC  +$7.10
 *   Rest    hit the stop    46,800.00   0.025 BTC  +$0.00   (stop was moved to entry)
 *   Total                                          +$19.50
 *
 * Pure (trade-parts.test.ts): the trade details and the journal both use it.
 * The rest's result is the total minus the parts, so the rows always add up
 * to the trade's real result (the entry fee and any swap sit with the rest).
 */
import type { ClosedTrade, CloseReason } from "./paper-engine";

export type PartRow = {
  /** "Part 1", "Part 2"... or "The rest". */
  label: string;
  /** How it closed, in plain words: "at 1R", "25% by hand", "hit the stop". */
  how: string;
  /** Exit price of this piece. */
  price: number;
  size: number;
  /** Share of the whole trade, 0-1. */
  share: number;
  /** Result of this piece, after its fees. */
  pnl: number;
  at: number;
};

export type PartsStory = {
  rows: PartRow[];
  total: number;
  /** The stop was moved to entry once the first part closed. */
  breakevenAfterFirst: boolean;
};

const REST_HOW: Record<CloseReason, string> = {
  "take-profit": "reached the target",
  "stop-loss": "hit the stop",
  manual: "closed by you",
  "stop-out": "stopped out (margin)",
  "rule-break": "closed (challenge rule broken)",
};

/** null when the trade closed in one go. */
export function partsStory(t: ClosedTrade): PartsStory | null {
  const done = (t.parts ?? []).filter((p) => p.done);
  if (!done.length) return null;
  const fullSize = t.startSize ?? t.size;
  const risk = Math.abs(t.entry - (t.initialStopLoss ?? t.stopLoss));
  const direction = t.side === "buy" ? 1 : -1;

  const rows: PartRow[] = done.map((p, i) => {
    const d = p.done!;
    const r = risk > 0 ? ((d.price - t.entry) * direction) / risk : 0;
    return {
      label: `Part ${i + 1}`,
      how: p.manual
        ? `${Math.round(p.share * 100)}% closed by hand`
        : `${Math.round(p.share * 100)}% at ${r.toFixed(1).replace(/\.0$/, "")}R`,
      price: d.price,
      size: d.size,
      share: d.size / fullSize,
      pnl: d.pnl,
      at: d.at,
    };
  });

  const partsSize = done.reduce((a, p) => a + p.done!.size, 0);
  const restSize = Math.max(0, fullSize - partsSize);
  const partsPnl = done.reduce((a, p) => a + p.done!.pnl, 0);
  if (restSize > 1e-12) {
    // `exit` is the average over every piece: take the parts back out of it.
    const restPrice =
      (t.exit * fullSize - done.reduce((a, p) => a + p.done!.price * p.done!.size, 0)) / restSize;
    rows.push({
      label: "The rest",
      how: REST_HOW[t.reason] ?? "closed",
      price: restPrice,
      size: restSize,
      share: restSize / fullSize,
      pnl: t.pnl - partsPnl,
      at: t.closedAt,
    });
  }
  return { rows, total: t.pnl, breakevenAfterFirst: !!t.beAfterFirst };
}

/**
 * Every real exit of a trade, for marks on its chart: "Exit" for a trade
 * closed in one go; "Part 1", "Part 2"... and "Rest" for one closed in parts.
 */
export function exitsOf(
  t: ClosedTrade,
): { label: string; at: number; price: number; pnl: number }[] {
  const story = partsStory(t);
  if (!story) return [{ label: "Exit", at: t.closedAt, price: t.exit, pnl: t.pnl }];
  return story.rows.map((r) => ({
    label: r.label === "The rest" ? "Rest" : r.label,
    at: r.at,
    price: r.price,
    pnl: r.pnl,
  }));
}

/** How a trade's last piece closed, in a few words for a chart label. */
const REASON_SHORT: Record<CloseReason, string> = {
  "take-profit": "TP hit",
  "stop-loss": "SL hit",
  manual: "Closed",
  "stop-out": "Stopped out",
  "rule-break": "Rule broken",
};

const signedMoney = (n: number) => `${n >= 0 ? "+" : "−"}$${Math.abs(n).toFixed(2)}`;

/**
 * Chart labels for a closed trade's exits, each at the price it really got
 * (never the average of the parts, a price nothing happened at):
 *   in one go   "TP hit +$190.91"
 *   in parts    "Part 1 · 50% +$51.20", then "TP hit +$139.71" for the rest
 */
export function exitMarks(
  t: ClosedTrade,
): { id: string; label: string; at: number; price: number; pnl: number }[] {
  const story = partsStory(t);
  const how = REASON_SHORT[t.reason] ?? "Closed";
  if (!story)
    return [
      {
        id: "exit",
        label: `${how} ${signedMoney(t.pnl)}`,
        at: t.closedAt,
        price: t.exit,
        pnl: t.pnl,
      },
    ];
  return story.rows.map((r, i) => {
    const rest = r.label === "The rest";
    return {
      id: rest ? "rest" : `part${i + 1}`,
      label: rest
        ? `${how} ${signedMoney(r.pnl)}`
        : `${r.label} · ${Math.round(r.share * 100)}% ${signedMoney(r.pnl)}`,
      at: r.at,
      price: r.price,
      pnl: r.pnl,
    };
  });
}
