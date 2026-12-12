"use client";
/**
 * The journal's trade table (/journal), Notion-style: every closed trade in
 * the current account, newest first. Choose which columns show (remembered),
 * sort by any column, filter and search, and fill in the setup grade, "did I
 * follow my plan" and a note right in the table. The logic is pure in
 * trade-table.ts; this file only draws it. Each trade is journaled
 * automatically when it closes; "Review" shows which still need answers.
 */
import { useScope } from "@/features/real/scope";
import { ArrowDown, ArrowUp, Columns3, NotebookPen, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { reviewProgress, updateReview, useReviews, type SetupGrade } from "../journal-store";
import { formatDuration, resultR } from "../trade-story";
import { dayKey } from "../journal-stats";
import {
  COLUMNS,
  DEFAULT_COLUMNS,
  DEFAULT_SORT,
  filterRows,
  nextSort,
  NO_FILTERS,
  readColumns,
  shownTotals,
  sortRows,
  toRows,
  type ColumnId,
  type Filters,
  type Row,
} from "../trade-table";

/** Which columns you chose to see (comma-separated ids). */
export const JOURNAL_COLUMNS_PREF = "jaguar-journal-columns";
const SETUPS: SetupGrade[] = ["A+", "A", "B", "C"];

/** `day` ("2026-12-01") shows only the trades that closed that day. */
export function JournalList({ day = null }: { day?: string | null }) {
  const journalBase = useScope().journal;
  const { closed: all } = usePaperAccount();
  const reviews = useReviews();
  const [savedCols, setSavedCols] = useLocalPref(JOURNAL_COLUMNS_PREF, DEFAULT_COLUMNS.join(","));
  const columns = readColumns(savedCols);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);

  const base = useMemo(
    () => toRows(day ? all.filter((t) => dayKey(t.closedAt) === day) : all, reviews),
    [all, day, reviews],
  );
  const shown = useMemo(() => sortRows(filterRows(base, filters), sort), [base, filters, sort]);
  const markets = useMemo(() => [...new Set(base.map((r) => r.trade.symbol))], [base]);
  const toReview = base.filter((r) => {
    const { done, total } = reviewProgress(r.review);
    return done < total;
  }).length;
  const totals = shownTotals(shown);
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  if (all.length === 0) {
    return (
      <div className="border-border mt-6 rounded-xl border border-dashed px-6 py-16 text-center">
        <NotebookPen className="text-muted mx-auto size-8" />
        <p className="mt-3 font-medium">No trades yet</p>
        <p className="text-muted mx-auto mt-1 max-w-sm text-sm">
          Every trade you close is saved here automatically, with its chart, ready for you to
          review.
        </p>
        <Link
          href="/trade"
          className="bg-brand text-brand-foreground mt-5 inline-flex h-9 items-center rounded-md px-4 text-sm font-semibold"
        >
          Go to Trade
        </Link>
      </div>
    );
  }

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const toggleColumn = (id: ColumnId) =>
    setSavedCols(
      (columns.includes(id)
        ? columns.filter((c) => c !== id)
        : COLUMNS.map((c) => c.id).filter((c) => c === id || columns.includes(c))
      ).join(","),
    );
  const select = "border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]";

  return (
    <div className="mt-6">
      {toReview > 0 && !day && (
        <p className="bg-brand/10 text-brand-ink mb-3 rounded-lg px-3 py-2 text-[13px]">
          {toReview} trade{toReview > 1 ? "s" : ""} waiting for your review. A few honest answers
          after each trade is how you find what to fix.
        </p>
      )}

      {/* Toolbar: search, filters, columns */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <label className="border-border bg-surface flex h-8 items-center gap-1.5 rounded-md border px-2">
          <Search className="text-muted size-3.5" aria-hidden />
          <input
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Search notes, reasons, mistakes"
            aria-label="Search trades"
            className="w-52 bg-transparent text-[12.5px] outline-none"
          />
        </label>
        <select
          aria-label="Market"
          value={filters.market}
          onChange={(e) => set({ market: e.target.value })}
          className={select}
        >
          <option value="">All markets</option>
          {markets.map((m) => (
            <option key={m} value={m}>
              {marketInfo(m)?.displayName ?? m}
            </option>
          ))}
        </select>
        <select
          aria-label="Side"
          value={filters.side}
          onChange={(e) => set({ side: e.target.value as Filters["side"] })}
          className={select}
        >
          <option value="">Buys and sells</option>
          <option value="buy">Buys</option>
          <option value="sell">Sells</option>
        </select>
        <select
          aria-label="Outcome"
          value={filters.outcome}
          onChange={(e) => set({ outcome: e.target.value as Filters["outcome"] })}
          className={select}
        >
          <option value="">Wins and losses</option>
          <option value="win">Wins</option>
          <option value="loss">Losses</option>
        </select>
        <select
          aria-label="Setup grade"
          value={filters.setup}
          onChange={(e) => set({ setup: e.target.value })}
          className={select}
        >
          <option value="">Any setup</option>
          {SETUPS.map((s) => (
            <option key={s} value={s}>
              Setup {s}
            </option>
          ))}
          <option value="none">Not graded</option>
        </select>
        <label className="text-muted flex items-center gap-1.5 text-[12.5px]">
          <input
            type="checkbox"
            checked={filters.needsReview}
            onChange={(e) => set({ needsReview: e.target.checked })}
          />
          Needs review
        </label>
        {filtered && (
          <button
            type="button"
            onClick={() => setFilters(NO_FILTERS)}
            className="text-muted hover:text-foreground text-[12.5px] font-medium"
          >
            Clear
          </button>
        )}
        <details className="relative ml-auto">
          <summary className="border-border hover:bg-foreground/5 flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium">
            <Columns3 className="size-3.5" aria-hidden /> Columns
          </summary>
          <div className="border-border bg-surface absolute right-0 z-30 mt-1 w-52 rounded-lg border p-2 shadow-lg">
            {COLUMNS.filter((c) => c.id !== "date").map((c) => (
              <label
                key={c.id}
                className="hover:bg-foreground/5 flex items-center gap-2 rounded px-1.5 py-1 text-[12.5px]"
              >
                <input
                  type="checkbox"
                  checked={columns.includes(c.id)}
                  onChange={() => toggleColumn(c.id)}
                />
                {c.label}
              </label>
            ))}
            <button
              type="button"
              onClick={() => setSavedCols(DEFAULT_COLUMNS.join(","))}
              className="text-muted hover:text-foreground mt-1 px-1.5 text-[11.5px]"
            >
              Back to the usual columns
            </button>
          </div>
        </details>
      </div>

      <div className="border-border bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full text-[13px]">
          <thead className="text-muted border-border border-b text-left text-[11px]">
            <tr>
              {columns.map((id) => {
                const col = COLUMNS.find((c) => c.id === id)!;
                const active = sort.by === id;
                return (
                  <th
                    key={id}
                    className={cn(
                      "px-4 py-2.5 font-medium whitespace-nowrap",
                      col.numeric && "text-right",
                    )}
                    aria-sort={
                      active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => setSort(nextSort(sort, id))}
                      className={cn(
                        "hover:text-foreground inline-flex items-center gap-0.5",
                        active && "text-foreground",
                      )}
                    >
                      {col.label}
                      {active &&
                        (sort.dir === "asc" ? (
                          <ArrowUp className="size-3" />
                        ) : (
                          <ArrowDown className="size-3" />
                        ))}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr
                key={row.trade.id}
                className="border-border hover:bg-foreground/[0.03] border-b last:border-0"
              >
                {columns.map((id) => (
                  <td
                    key={id}
                    className={cn(
                      "px-4 py-2",
                      COLUMNS.find((c) => c.id === id)!.numeric && "text-right",
                    )}
                  >
                    <CellView id={id} row={row} href={`${journalBase}/${row.trade.id}`} />
                  </td>
                ))}
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={columns.length} className="text-muted px-4 py-8 text-center">
                  No trades match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-muted tabular mt-2 text-[12px]">
        {totals.trades} trade{totals.trades === 1 ? "" : "s"} shown · {totals.pnl >= 0 ? "+" : "−"}
        {formatMoney(Math.abs(totals.pnl))} · {Math.round(totals.winRate)}% won · average{" "}
        {totals.avgR >= 0 ? "+" : ""}
        {totals.avgR.toFixed(2)}R
      </p>
    </div>
  );
}

const edit =
  "border-border hover:border-foreground/30 rounded border bg-transparent px-1 py-0.5 text-[12.5px]";

function CellView({ id, row, href }: { id: ColumnId; row: Row; href: string }) {
  const { trade: t, review: r } = row;
  switch (id) {
    case "date":
      return (
        <Link href={href} className="whitespace-nowrap hover:underline">
          {new Date(t.closedAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </Link>
      );
    case "market":
      return (
        <Link href={href} className="flex items-center gap-2 font-medium whitespace-nowrap">
          <CoinBadge symbol={t.symbol} className="size-5 text-[8px]" />
          {marketInfo(t.symbol)?.displayName ?? t.symbol}
        </Link>
      );
    case "side":
      return <span className="font-medium">{t.side === "buy" ? "Buy" : "Sell"}</span>;
    case "result":
      return (
        <span className={cn("tabular font-semibold", t.pnl >= 0 ? "text-profit" : "text-loss")}>
          {t.pnl >= 0 ? "+" : "−"}
          {formatMoney(Math.abs(t.pnl))}
        </span>
      );
    case "r": {
      const v = resultR(t);
      return (
        <span className="tabular text-muted">
          {v >= 0 ? "+" : ""}
          {v.toFixed(2)}R
        </span>
      );
    }
    case "held":
      return (
        <span className="text-muted whitespace-nowrap">
          {formatDuration(t.closedAt - t.openedAt)}
        </span>
      );
    case "setup":
      return (
        <select
          aria-label="Setup grade"
          value={r.setup ?? ""}
          onChange={(e) =>
            updateReview(t.id, { setup: (e.target.value || undefined) as SetupGrade | undefined })
          }
          className={edit}
        >
          <option value="">–</option>
          {SETUPS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      );
    case "plan":
      return (
        <select
          aria-label="Followed plan"
          value={r.followedPlan === undefined ? "" : r.followedPlan ? "yes" : "no"}
          onChange={(e) =>
            updateReview(t.id, {
              followedPlan: e.target.value === "" ? undefined : e.target.value === "yes",
            })
          }
          className={edit}
        >
          <option value="">–</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      );
    case "execution":
      return <span className="text-muted">{r.execution ?? "–"}</span>;
    case "reasons":
      return <span className="text-muted">{r.reasons.join(", ") || "–"}</span>;
    case "mistakes":
      return <span className="text-muted">{r.mistakes.join(", ") || "–"}</span>;
    case "note":
      return (
        <input
          key={r.note}
          defaultValue={r.note}
          aria-label="Note"
          placeholder="Add a note"
          onBlur={(e) => e.target.value !== r.note && updateReview(t.id, { note: e.target.value })}
          className={cn(edit, "w-48")}
        />
      );
    case "review": {
      const { done, total } = reviewProgress(r);
      return (
        <Link
          href={href}
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
            done === total
              ? "bg-profit/10 text-profit"
              : "bg-brand/15 text-brand-ink hover:bg-brand/25",
          )}
        >
          {done === total ? "Reviewed" : done ? `${done}/${total} answered` : "Review"}
        </Link>
      );
    }
  }
}
