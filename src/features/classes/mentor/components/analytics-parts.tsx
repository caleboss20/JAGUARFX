"use client";
/**
 * The pieces of the mentor's Analytics page (performance-page.tsx lays them out):
 *
 *   KeyNumbers      four numbers, each against the period before (or the class)
 *   Breakdown       which rules break, and results by market, session, weekday...
 *   StudentTable    one row per student: sort any column, search, download as CSV
 *
 * Every number comes from shared/results (analytics.ts, performance.ts), worked out
 * once; these only show them. Rule-keeping is not money, so its changes stay in plain
 * text: green and red are for profit and loss only.
 */
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  isThin,
  rate,
  tableCsv,
  type Analytics,
  type Slice,
  type StudentRow,
} from "../../shared/results/analytics";
import type { Stats } from "../../shared/results/performance";
import { deviceTimeZone } from "../../shared/rules/class-time";
import { Face, TradingNow } from "../../shared/components/face";
import { FLAT_CARD } from "../../shared/components/figures";
import { resultColour, rText, shortDay } from "../../shared/components/words";

const pct = (n: number | null) => (n === null ? "None" : `${n}%`);
const keptRate = (s: Stats) => rate(s.kept, s.trades);

/** "+12 points", "-3 points", "the same". */
function pointsText(now: number | null, before: number | null) {
  if (now === null || before === null) return null;
  const moved = now - before;
  if (moved === 0) return "the same";
  return `${moved > 0 ? "+" : ""}${moved} ${Math.abs(moved) === 1 ? "point" : "points"}`;
}
function countText(now: number, before: number | null) {
  if (before === null) return null;
  const moved = now - before;
  return moved === 0 ? "the same" : `${moved > 0 ? "+" : ""}${moved}`;
}

export function KeyNumbers({
  a,
  vs,
  classKept,
}: {
  a: Analytics;
  /** "the 30 days before": what the comparisons are against. Null for all time. */
  vs: string | null;
  /** With one student picked: the whole class's rate of kept rules, to compare with. */
  classKept?: number | null;
}) {
  const before = a.before;
  const kept = keptRate(a.now);
  const items = [
    {
      name: "Kept every rule",
      value: pct(kept),
      note:
        classKept !== undefined
          ? `Class: ${pct(classKept)}`
          : before && pointsText(kept, keptRate(before)),
    },
    {
      name: "Trades",
      value: String(a.now.trades),
      note: before && countText(a.now.trades, before.trades),
    },
    {
      name: "Average result",
      value: a.now.averageR === null ? "None" : rText(a.now.averageR, 2),
      className: resultColour(a.now.averageR ?? 0),
      note:
        before?.averageR != null && a.now.averageR !== null
          ? `Before: ${rText(before.averageR, 2)}`
          : null,
      // Already says what it compares with.
      plain: true,
    },
    // How many students trade means nothing for one student: how often they win does.
    classKept === undefined
      ? {
          name: "Students trading",
          value: String(a.active.now),
          note: countText(a.active.now, a.active.before),
        }
      : {
          name: "Won",
          value: pct(rate(a.now.wins, a.now.trades)),
          note:
            before && pointsText(rate(a.now.wins, a.now.trades), rate(before.wins, before.trades)),
          plain: true,
        },
  ];
  return (
    <section aria-label="Key numbers">
      <ul className={cn(FLAT_CARD, "grid grid-cols-2 gap-px overflow-hidden @3xl:grid-cols-4")}>
        {items.map((x) => (
          <li key={x.name} className="min-w-0 px-5 py-4">
            <p className="text-muted text-[12.5px] font-medium">{x.name}</p>
            <p className={cn("tabular mt-1 text-[26px] font-semibold tracking-tight", x.className)}>
              {x.value}
            </p>
            <p className="text-muted tabular mt-0.5 min-h-4 text-[12px]">
              {x.note &&
                (vs && classKept === undefined && !("plain" in x) ? `${x.note} vs ${vs}` : x.note)}
            </p>
          </li>
        ))}
      </ul>
      {a.now.trades > 0 && isThin(a.now.trades) && (
        <p className="text-muted mt-2 text-[12.5px]">
          Only {a.now.trades} {a.now.trades === 1 ? "trade" : "trades"}: these numbers can still be
          luck. They mean more after {10} or so.
        </p>
      )}
    </section>
  );
}

type View = "rules" | "order" | "market" | "session" | "weekday" | "strategy" | "nth";
const VIEWS: { view: View; label: string }[] = [
  { view: "rules", label: "Rules broken" },
  { view: "market", label: "Market" },
  { view: "session", label: "Session" },
  { view: "weekday", label: "Weekday" },
  { view: "strategy", label: "Strategy" },
  { view: "order", label: "Order type" },
  { view: "nth", label: "Trade of the day" },
];

/** Where things go right and wrong, one way of cutting the trades at a time. */
export function Breakdown({
  a,
  strategies,
  byDayOrder,
}: {
  a: Analytics;
  strategies: Slice[];
  byDayOrder: Slice[];
}) {
  const [view, setView] = useState<View>("rules");
  const slices: Record<Exclude<View, "rules">, Slice[]> = {
    market: a.byMarket,
    session: a.bySession,
    weekday: a.byWeekday,
    order: a.byOrder,
    strategy: strategies,
    nth: byDayOrder,
  };
  return (
    <section className={cn(FLAT_CARD, "min-w-0 p-5")}>
      <h2 className="text-[15px] font-semibold">Where it goes right and wrong</h2>
      <div role="tablist" aria-label="Cut the trades by" className="mt-3 flex flex-wrap gap-1">
        {VIEWS.map((v) => (
          <button
            key={v.view}
            type="button"
            role="tab"
            aria-selected={v.view === view}
            onClick={() => setView(v.view)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors",
              v.view === view
                ? "bg-foreground text-background"
                : "text-muted hover:text-foreground bg-foreground/5",
            )}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-4">
        {view === "rules" ? <BrokenRules a={a} /> : <Slices slices={slices[view]} />}
      </div>
    </section>
  );
}

function BrokenRules({ a }: { a: Analytics }) {
  if (a.broken.length === 0)
    return <p className="text-muted text-[13px]">No rule was broken in these trades.</p>;
  const most = a.broken[0].count;
  return (
    <ul className="space-y-3">
      {a.broken.map((b) => (
        <li key={b.kind}>
          <p className="tabular flex justify-between gap-3 text-[13px]">
            <span className="font-medium">{b.name}</span>
            <span>
              {b.count} {b.count === 1 ? "time" : "times"}
            </span>
          </p>
          <Meter share={b.count / most} amber />
        </li>
      ))}
    </ul>
  );
}

function Slices({ slices }: { slices: Slice[] }) {
  if (slices.length === 0) return <p className="text-muted text-[13px]">No trades here.</p>;
  const most = Math.max(...slices.map((s) => s.trades));
  return (
    <ul className="space-y-3">
      {slices.map((s) => (
        <li key={s.name}>
          <p className="tabular flex items-baseline justify-between gap-3 text-[13px]">
            <span dir="auto" className="min-w-0 truncate font-medium">
              {s.name}
            </span>
            <span className="text-muted shrink-0 text-[12px]">
              {s.trades} · kept {pct(keptRate(s))} ·{" "}
              <span className={cn("font-semibold", resultColour(s.averageR ?? 0))}>
                {s.averageR === null ? "no stop" : rText(s.averageR, 2)}
              </span>
            </span>
          </p>
          <Meter share={s.trades / most} />
        </li>
      ))}
    </ul>
  );
}

/** A thin line under a row, as long as its share. Amber is a broken rule, never a loss. */
const Meter = ({ share, amber = false }: { share: number; amber?: boolean }) => (
  <div className="bg-foreground/5 mt-1.5 h-1 overflow-hidden rounded-full">
    <div
      className={cn("h-full rounded-full", amber ? "bg-brand" : "bg-foreground/60")}
      style={{ width: `${Math.max(4, share * 100)}%` }}
    />
  </div>
);

type SortKey = "name" | "trades" | "kept" | "change" | "won" | "averageR" | "lastActive";
const COLUMNS: { key: SortKey; name: string; right?: boolean }[] = [
  { key: "name", name: "Student" },
  { key: "trades", name: "Trades", right: true },
  { key: "kept", name: "Kept every rule", right: true },
  { key: "change", name: "Change", right: true },
  { key: "won", name: "Won", right: true },
  { key: "averageR", name: "Average result", right: true },
  { key: "lastActive", name: "Last trade", right: true },
];

/** What each column sorts by. Missing values always go last, whichever way. */
function sortValue(row: StudentRow, key: SortKey): string | number | null {
  const kept = keptRate(row.stats);
  switch (key) {
    case "name":
      return row.student.name.toLowerCase();
    case "trades":
      return row.stats.trades;
    case "kept":
      return kept;
    case "change":
      return kept === null || row.keptBefore === null ? null : kept - row.keptBefore;
    case "won":
      return rate(row.stats.wins, row.stats.trades);
    case "averageR":
      return row.stats.averageR;
    case "lastActive":
      return row.lastActive;
  }
}

/** Like a spreadsheet: every student, any column sorted, a search, and a CSV download. */
export function StudentTable({
  rows,
  hasBefore,
  onOpen,
}: {
  rows: StudentRow[];
  /** False for all time, where there is nothing to compare with. */
  hasBefore: boolean;
  onOpen: (row: StudentRow) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: "trades", down: true });
  const [search, setSearch] = useState("");
  const columns = COLUMNS.filter((c) => hasBefore || c.key !== "change");
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    const found = rows.filter(
      (r) =>
        !words ||
        r.student.name.toLowerCase().includes(words) ||
        r.cls.name.toLowerCase().includes(words),
    );
    return found.toSorted((x, y) => {
      const a = sortValue(x, sort.key);
      const b = sortValue(y, sort.key);
      if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
      const order = a < b ? -1 : a > b ? 1 : 0;
      return sort.down ? -order : order;
    });
  }, [rows, search, sort]);

  const download = () => {
    const blob = new Blob([tableCsv(shown, deviceTimeZone())], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "jaguar-students.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section className={cn(FLAT_CARD, "p-5")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Every student</h2>
        <div className="flex items-center gap-2">
          <label className="relative">
            <span className="sr-only">Search students</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or class"
              className="bg-background border-border h-9 w-56 rounded-lg border px-3 text-[13px]"
            />
          </label>
          <button
            type="button"
            onClick={download}
            className="bg-background border-border hover:bg-foreground/5 h-9 rounded-lg border px-3 text-[13px] font-semibold"
          >
            Download CSV
          </button>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="tabular w-full min-w-[720px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort.down ? "descending" : "ascending") : undefined}
                    className={cn(
                      "bg-foreground/5 text-muted p-0 text-[12px] font-medium first:rounded-l-lg last:rounded-r-lg",
                      c.right ? "text-right" : "text-left",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSort({ key: c.key, down: active ? !sort.down : c.key !== "name" })
                      }
                      className={cn(
                        "hover:text-foreground w-full px-3 py-2.5 whitespace-nowrap",
                        c.right ? "text-right" : "text-left",
                        active && "text-foreground",
                      )}
                    >
                      {c.name}
                      {active && <span aria-hidden>{sort.down ? " ↓" : " ↑"}</span>}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const kept = keptRate(r.stats);
              return (
                <tr key={`${r.cls.id} ${r.student.id}`} className="hover:bg-foreground/[0.03]">
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpen(r)}
                      className="group flex items-center gap-2.5 text-left"
                    >
                      <Face student={r.student} />
                      <span className="min-w-0">
                        <span dir="auto" className="block font-semibold group-hover:underline">
                          {r.student.name}
                        </span>
                        <span dir="auto" className="text-muted block text-[12px]">
                          {r.cls.name} <TradingNow student={r.student} className="ml-1" />
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right">{r.stats.trades}</td>
                  <td
                    className={cn("px-3 py-2.5 text-right", isThin(r.stats.trades) && "text-muted")}
                    // A rate from a handful of trades is as much luck as skill.
                    title={
                      isThin(r.stats.trades)
                        ? `Only ${r.stats.trades} trades: could be luck`
                        : undefined
                    }
                  >
                    {pct(kept)}
                    {isThin(r.stats.trades) && r.stats.trades > 0 && (
                      <span className="text-muted ml-1 text-[11px]">few</span>
                    )}
                  </td>
                  {hasBefore && (
                    <td className="text-muted px-3 py-2.5 text-right">
                      {pointsText(kept, r.keptBefore) ?? "None"}
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-right">
                    {pct(rate(r.stats.wins, r.stats.trades))}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 text-right font-semibold",
                      resultColour(r.stats.averageR ?? 0),
                    )}
                  >
                    {r.stats.averageR === null ? "None" : rText(r.stats.averageR, 2)}
                  </td>
                  <td className="text-muted px-3 py-2.5 text-right">
                    {r.lastActive === null ? "Never" : shortDay(r.lastActive)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="text-muted py-8 text-center text-[13px]">No student matches.</p>
        )}
      </div>
    </section>
  );
}
