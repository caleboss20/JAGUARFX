/**
 * The journal's trade table, Notion-style (components/journal-list.tsx):
 * pick the columns you want, sort by any of them, filter and search. Pure
 * (tested in trade-table.test.ts); the component only draws it.
 *
 * Columns are data: each says how to read its value from a trade and its
 * review, so sorting, filtering and showing never repeat that logic.
 */
import { marketInfo } from "@/features/market/symbols";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { EMPTY_REVIEW, reviewProgress, type Review } from "./journal-store";
import { resultR } from "./trade-story";

export type Row = { trade: ClosedTrade; review: Review };

export type ColumnId =
  | "date"
  | "market"
  | "side"
  | "result"
  | "r"
  | "held"
  | "setup"
  | "plan"
  | "execution"
  | "reasons"
  | "mistakes"
  | "note"
  | "review";

export type Column = {
  id: ColumnId;
  label: string;
  /** The value sorted on (numbers sort as numbers, text as text). */
  sortValue: (row: Row) => number | string;
  /** Right-aligned numbers. */
  numeric?: boolean;
};

const SETUP_ORDER: Record<string, number> = { "A+": 4, A: 3, B: 2, C: 1 };
const EXECUTION_ORDER: Record<string, number> = { Great: 4, Good: 3, Okay: 2, Poor: 1 };

export const COLUMNS: Column[] = [
  { id: "date", label: "Date", sortValue: (r) => r.trade.closedAt },
  {
    id: "market",
    label: "Market",
    sortValue: (r) => marketInfo(r.trade.symbol)?.displayName ?? r.trade.symbol,
  },
  { id: "side", label: "Side", sortValue: (r) => r.trade.side },
  { id: "result", label: "Result", sortValue: (r) => r.trade.pnl, numeric: true },
  { id: "r", label: "R", sortValue: (r) => resultR(r.trade), numeric: true },
  { id: "held", label: "Held", sortValue: (r) => r.trade.closedAt - r.trade.openedAt },
  { id: "setup", label: "Setup", sortValue: (r) => SETUP_ORDER[r.review.setup ?? ""] ?? 0 },
  {
    id: "plan",
    label: "Followed plan",
    sortValue: (r) => (r.review.followedPlan === undefined ? 0 : r.review.followedPlan ? 2 : 1),
  },
  {
    id: "execution",
    label: "Execution",
    sortValue: (r) => EXECUTION_ORDER[r.review.execution ?? ""] ?? 0,
  },
  { id: "reasons", label: "Why I took it", sortValue: (r) => r.review.reasons.join(", ") },
  { id: "mistakes", label: "Mistakes", sortValue: (r) => r.review.mistakes.join(", ") },
  { id: "note", label: "Note", sortValue: (r) => r.review.note },
  {
    id: "review",
    label: "Review",
    sortValue: (r) => {
      const { done, total } = reviewProgress(r.review);
      return total ? done / total : 0;
    },
  },
];

/** What a beginner sees first; the rest are a click away. */
export const DEFAULT_COLUMNS: ColumnId[] = [
  "date",
  "market",
  "side",
  "result",
  "r",
  "held",
  "setup",
  "review",
];

/** Saved as "date,market,result": unknown names are dropped, and the date always stays. */
export function readColumns(saved: string): ColumnId[] {
  const known = new Set(COLUMNS.map((c) => c.id));
  const ids = saved.split(",").filter((s): s is ColumnId => known.has(s as ColumnId));
  const unique = [...new Set(ids)];
  if (!unique.length) return DEFAULT_COLUMNS;
  return unique.includes("date") ? unique : ["date", ...unique];
}

export type Sort = { by: ColumnId; dir: "asc" | "desc" };
export const DEFAULT_SORT: Sort = { by: "date", dir: "desc" };

export type Filters = {
  search: string;
  market: string; // "" = all
  side: "" | "buy" | "sell";
  outcome: "" | "win" | "loss";
  setup: string; // "" = all, else A+ / A / B / C, or "none"
  needsReview: boolean;
};
export const NO_FILTERS: Filters = {
  search: "",
  market: "",
  side: "",
  outcome: "",
  setup: "",
  needsReview: false,
};

export function needsReview(review: Review): boolean {
  const { done, total } = reviewProgress(review);
  return done < total;
}

export function filterRows(rows: Row[], f: Filters): Row[] {
  const words = f.search.trim().toLowerCase();
  return rows.filter(({ trade: t, review: r }) => {
    if (f.market && t.symbol !== f.market) return false;
    if (f.side && t.side !== f.side) return false;
    if (f.outcome === "win" && !(t.pnl > 0)) return false;
    if (f.outcome === "loss" && t.pnl > 0) return false;
    if (f.setup === "none" ? r.setup : f.setup && r.setup !== f.setup) return false;
    if (f.needsReview && !needsReview(r)) return false;
    if (words) {
      const text = [
        marketInfo(t.symbol)?.displayName ?? t.symbol,
        r.note,
        r.management,
        ...r.reasons,
        ...r.mistakes,
        r.feelingIn ?? "",
        r.feelingOut ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!text.includes(words)) return false;
    }
    return true;
  });
}

export function sortRows(rows: Row[], sort: Sort): Row[] {
  const col = COLUMNS.find((c) => c.id === sort.by) ?? COLUMNS[0];
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = col.sortValue(a);
    const y = col.sortValue(b);
    const cmp =
      typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    // Ties keep newest first, so the order never jumps around.
    return cmp * sign || b.trade.closedAt - a.trade.closedAt;
  });
}

/** Click a header: sort by it (biggest or newest first), click again to flip. */
export function nextSort(current: Sort, by: ColumnId): Sort {
  if (current.by !== by) return { by, dir: "desc" };
  return { by, dir: current.dir === "desc" ? "asc" : "desc" };
}

export function toRows(trades: ClosedTrade[], reviews: Readonly<Record<string, Review>>): Row[] {
  return trades.map((trade) => ({ trade, review: { ...EMPTY_REVIEW, ...reviews[trade.id] } }));
}

/** Totals for what's shown: the table's footer. */
export function shownTotals(rows: Row[]) {
  const wins = rows.filter((r) => r.trade.pnl > 0).length;
  return {
    trades: rows.length,
    pnl: rows.reduce((a, r) => a + r.trade.pnl, 0),
    winRate: rows.length ? (wins / rows.length) * 100 : 0,
    avgR: rows.length ? rows.reduce((a, r) => a + resultR(r.trade), 0) / rows.length : 0,
  };
}
