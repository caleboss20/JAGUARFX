"use client";
/**
 * The journal home (/journal): a month at a glance, then the trades.
 *
 *  - Calendar: each day tinted by how big its result was (a heatmap, not
 *    just green / red), a "3W · 2L" count, one dot per trade in the order
 *    they closed (so "lost, lost, then won" is visible), and a "Week" column at the end
 *    of every row so the weekly breakdown sits right where you read it.
 *  - Summary: the month's result with its growth line, win rate, what an
 *    average trade earns (in R), wins vs losses side by side, and the spread
 *    of results in R.
 *  - Coach's note: one plain-English line on what the month's numbers say.
 *  - Click a day to open its "Day replay" (day-preview.tsx): every trade
 *    that day with its chart to replay and your review notes. The list
 *    below shows only that day's trades while it's selected.
 *
 * All the numbers come from journal-stats.ts (unit-tested).
 */
import { ChevronLeft, ChevronRight, Lightbulb, NotebookPen, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { JournalDownload } from "./journal-download";
import { useNotes, type Note } from "@/features/notes/notes-store";
import {
  byDay,
  dayKey,
  formatIn,
  heatLevel,
  inMonth,
  monthGrid,
  R_BUCKETS,
  rDistribution,
  summarize,
  valueIn,
  weeksOf,
  type Summary,
  type WeekStats,
  type Unit,
} from "../journal-stats";
import { formatDuration } from "../trade-story";
import { DayPreview } from "./day-preview";
import { RExplainer, Term } from "./journal-help";
import { JournalList } from "./journal-list";

const UNITS: { unit: Unit; hint: string }[] = [
  { unit: "$", hint: "Money" },
  { unit: "%", hint: "% of your starting balance" },
  { unit: "R", hint: "R: results measured in risk (1R = what you risked)" },
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Today's date key, read only in the browser (the server renders without it),
 * so the page never shows a server-time "today" that differs from yours.
 */
const noop = () => () => {};
function useToday(): string | null {
  return useSyncExternalStore(
    noop,
    () => dayKey(Date.now()),
    () => null,
  );
}

/** Colour strength for heat levels 1-4 (GitHub-style: light to deep). */
const HEAT_PCT = [0, 16, 34, 62, 92];

/** A day's background: deeper green / red for bigger wins / losses. */
function tint(total: number, level: number): string | undefined {
  if (level === 0) return undefined;
  const color = total > 0 ? "var(--color-profit)" : "var(--color-loss)";
  return `color-mix(in oklab, ${color} ${HEAT_PCT[level]}%, transparent)`;
}

const tone = (v: number) => (v > 0 ? "text-profit" : v < 0 ? "text-loss" : "text-muted");

/** Months from this month to the one holding `day` ("2026-12-03"). */
function monthsTo(day: string): number {
  const [y, m] = day.split("-").map(Number);
  const now = new Date();
  return (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth());
}

export function JournalView() {
  const { closed, startingBalance } = usePaperAccount();
  const today = useToday();
  // Notes you added to the journal (Notes > "Add to journal"), by day.
  const notes = useNotes();
  const notesByDay = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of notes)
      if (n.journalDay) map.set(n.journalDay, [...(map.get(n.journalDay) ?? []), n]);
    return map;
  }, [notes]);
  // A link like /journal?day=2026-12-03 opens that day.
  const linked = useSearchParams().get("day");
  const linkedDay = linked && /^\d{4}-\d{2}-\d{2}$/.test(linked) ? linked : null;
  // The month shown, counted from this one. Until you move it yourself: a
  // linked day's month, or (when nothing closed this month, e.g. right after
  // importing your history) the month of your latest trade.
  const [picked, setPicked] = useState<number | null>(null);
  const autoOffset = useMemo(() => {
    if (linkedDay) return monthsTo(linkedDay);
    if (!today || !closed.length) return 0;
    const latest = dayKey(closed.reduce((m, t) => Math.max(m, t.closedAt), 0));
    const [ly, lm] = latest.split("-").map(Number);
    const [ty, tm] = today.split("-").map(Number);
    return Math.min(0, (ly - ty) * 12 + (lm - tm));
  }, [linkedDay, today, closed]);
  const monthOffset = picked ?? autoOffset;
  const [unit, setUnit] = useState<Unit>("$");
  const [day, setDay] = useState<string | null>(linkedDay);

  // The month shown, counted from the current one (0 = this month).
  const [year, month] = useMemo(() => {
    const [y, m] = (today ?? dayKey(0)).split("-").map(Number);
    const d = new Date(y, m - 1 + monthOffset, 1);
    return [d.getFullYear(), d.getMonth()];
  }, [today, monthOffset]);

  const stats = useMemo(() => {
    const trades = inMonth(closed, year, month).sort((a, b) => a.closedAt - b.closedAt);
    const days = byDay(trades, unit, startingBalance);
    const grid = monthGrid(year, month);
    return {
      trades,
      days,
      grid,
      weeks: weeksOf(grid, days, month),
      summary: summarize(trades, unit, startingBalance),
      buckets: rDistribution(trades),
      maxAbs: Math.max(0, ...[...days.values()].map((d) => Math.abs(d.total))),
      curve: trades.reduce<number[]>(
        (acc, t) => [...acc, (acc.at(-1) ?? 0) + valueIn(t, unit, startingBalance)],
        [0],
      ),
    };
  }, [closed, year, month, unit, startingBalance]);

  if ((closed.length === 0 && notesByDay.size === 0) || today === null) return <JournalList />;

  const monthName = new Date(year, month, 1).toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });
  const closePreview = () => setDay(null);
  const changeMonth = (by: number) => {
    setPicked(monthOffset + by);
    setDay(null);
  };

  return (
    <div className="mt-4">
      {/* Month bar: navigation, unit switch */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <IconButton label="Previous month" onClick={() => changeMonth(-1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <h2 className="min-w-36 text-center text-[15px] font-semibold">{monthName}</h2>
          <IconButton label="Next month" onClick={() => changeMonth(1)}>
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
        {monthOffset !== 0 && (
          <button
            type="button"
            onClick={() => changeMonth(-monthOffset)}
            className="text-muted hover:text-foreground rounded-md px-2 py-1 text-xs font-medium"
          >
            This month
          </button>
        )}
        <div
          role="radiogroup"
          aria-label="Show results in"
          className="bg-foreground/[0.05] ml-auto flex rounded-full p-0.5"
        >
          {UNITS.map(({ unit: u, hint }) => (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={unit === u}
              title={hint}
              onClick={() => setUnit(u)}
              className={cn(
                "h-7 w-9 rounded-full text-xs font-semibold transition-colors",
                unit === u
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-muted hover:text-foreground",
              )}
            >
              {u}
            </button>
          ))}
        </div>
        <Term k="units" align="right" />
        <JournalDownload />
      </div>

      <CoachNote summary={stats.summary} />
      <RExplainer trade={closed[0]} />

      <div className="mt-3 space-y-3">
        {/* Calendar */}
        <div className="border-border bg-surface rounded-xl border p-2">
          <div className="text-muted grid grid-cols-7 gap-1 px-0.5 pb-1 text-center text-[11px] font-medium">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          {stats.weeks.map((week, w) => (
            <div key={week.index} className="grid grid-cols-7 gap-1 pb-1">
              {stats.grid.slice(w * 7, w * 7 + 7).map((date) => {
                const key = dayKey(date.getTime());
                const d = stats.days.get(key);
                const outside = date.getMonth() !== month;
                const dayNotes = outside ? undefined : notesByDay.get(key);
                const selected = day === key;
                const level = d && !outside ? heatLevel(d.total, stats.maxAbs) : 0;
                const deep = level >= 3; // white text on the deepest shades
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={(!d && !dayNotes) || outside}
                    onClick={() => setDay(selected ? null : key)}
                    aria-pressed={selected}
                    aria-label={`${
                      d
                        ? `${date.toDateString()}: ${d.trades} trade${d.trades > 1 ? "s" : ""} (${d.wins} won, ${d.trades - d.wins} lost), ${formatIn(d.total, unit)}`
                        : date.toDateString()
                    }${dayNotes ? `, ${dayNotes.length} note${dayNotes.length > 1 ? "s" : ""}` : ""}`}
                    style={{ background: tint(d?.total ?? 0, level) }}
                    className={cn(
                      "relative flex h-[4.5rem] flex-col rounded-lg p-1.5 text-left transition-shadow",
                      outside && "opacity-30",
                      !d && !outside && "bg-foreground/[0.025]",
                      (d || dayNotes) &&
                        !outside &&
                        "hover:ring-foreground/20 cursor-pointer hover:ring-1",
                      selected && "ring-brand ring-2 hover:ring-2",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        key === today
                          ? "bg-brand text-brand-foreground -m-0.5 grid size-5 place-items-center rounded-full"
                          : deep
                            ? "text-white/80"
                            : "text-muted",
                      )}
                    >
                      {date.getDate()}
                    </span>
                    {d && !outside && (
                      <span
                        className={cn(
                          "absolute top-1.5 right-1.5 text-[10px] font-semibold",
                          deep ? "text-white/90" : "text-muted",
                        )}
                        aria-hidden
                      >
                        {d.wins}W · {d.trades - d.wins}L
                      </span>
                    )}
                    {d && !outside && (
                      <>
                        <span
                          className={cn(
                            "tabular mt-auto truncate text-[12px] font-semibold",
                            deep ? "text-white" : tone(d.total),
                          )}
                        >
                          {formatIn(d.total, unit)}
                        </span>
                        {/* One dot per trade, in the order they closed: green = win, red = loss */}
                        <span className="mt-0.5 flex items-center gap-0.5" aria-hidden>
                          {d.sequence.slice(0, 8).map((won, i) => (
                            <span
                              key={i}
                              className={cn(
                                "size-1.5 rounded-full",
                                won ? "bg-profit" : "bg-loss",
                                deep && "ring-1 ring-white/80",
                              )}
                            />
                          ))}
                          {d.trades > 8 && (
                            <span
                              className={cn(
                                "ml-0.5 text-[9px] font-semibold",
                                deep ? "text-white/90" : "text-muted",
                              )}
                            >
                              +{d.trades - 8}
                            </span>
                          )}
                        </span>
                      </>
                    )}
                    {dayNotes && (
                      <span
                        className={cn(
                          "absolute right-1.5 bottom-1.5 flex items-center gap-0.5 text-[10px] font-semibold",
                          level >= 3 ? "text-white/90" : "text-muted",
                        )}
                        title={`${dayNotes.length} note${dayNotes.length > 1 ? "s" : ""} from Notes`}
                        aria-hidden
                      >
                        <NotebookPen className="size-3" />
                        {dayNotes.length > 1 && dayNotes.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          {/* Legend: GitHub-style scale for losses and wins */}
          <div className="text-muted flex items-center justify-end gap-1 px-1 pt-1 text-[10px]">
            <Term k="heatmap" align="right" />
            <span className="mr-1">Bigger loss</span>
            {[4, 3, 2, 1].map((l) => (
              <span
                key={`l${l}`}
                className="size-3 rounded-[3px]"
                style={{ background: tint(-1, l) }}
              />
            ))}
            <span className="bg-foreground/[0.06] mx-0.5 size-3 rounded-[3px]" />
            {[1, 2, 3, 4].map((l) => (
              <span
                key={`w${l}`}
                className="size-3 rounded-[3px]"
                style={{ background: tint(1, l) }}
              />
            ))}
            <span className="ml-1">Bigger win</span>
          </div>
        </div>

        {/* Below the calendar: the month in numbers, and week by week */}
        <div className="grid gap-3 lg:grid-cols-2">
          <MonthSummary
            summary={stats.summary}
            unit={unit}
            curve={stats.curve}
            buckets={stats.buckets}
          />
          <WeeklyBreakdown
            weeks={stats.weeks}
            unit={unit}
            month={month}
            year={year}
            today={today}
          />
        </div>
      </div>

      {day && (
        <div className="mt-5 flex items-center gap-2 text-[13px]">
          <span className="text-muted">Showing trades from</span>
          <span className="bg-brand/15 text-brand-ink inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 font-semibold">
            {new Date(`${day}T12:00`).toLocaleDateString(undefined, {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
            <button
              type="button"
              aria-label="Show all trades"
              onClick={() => setDay(null)}
              className="hover:bg-brand/25 grid size-5 place-items-center rounded-full"
            >
              <X className="size-3" />
            </button>
          </span>
        </div>
      )}
      <JournalList day={day} />
      {day && (
        <DayPreview
          day={day}
          trades={closed.filter((t) => dayKey(t.closedAt) === day)}
          notes={notesByDay.get(day) ?? []}
          unit={unit}
          startingBalance={startingBalance}
          onClose={closePreview}
        />
      )}
    </div>
  );
}

function IconButton(props: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      className="text-muted hover:text-foreground hover:bg-foreground/[0.06] grid size-8 place-items-center rounded-md"
    >
      {props.children}
    </button>
  );
}

/** One plain-English line on what this month's numbers say. */
function CoachNote({ summary: s }: { summary: Summary }) {
  let note: string;
  if (s.trades === 0) note = "No trades closed this month. Your days fill in here as you trade.";
  else if (s.trades < 5)
    note = `${s.trades} trade${s.trades > 1 ? "s" : ""} so far. A few more and these numbers start to mean something.`;
  else if (s.expectancyR > 0.1)
    note = `Each trade earns you about ${s.expectancyR.toFixed(2)}R on average. That's an edge: keep following the same plan.`;
  else if (Math.abs(s.avgLoss) > s.avgWin)
    note =
      "Your average loss is bigger than your average win. Let winners reach the target and keep stops where you planned them.";
  else if (s.winRate < 40)
    note = "Fewer than 4 in 10 trades win. Be pickier: wait for your best setups only.";
  else note = "You're close to break-even. Your reviews will show which trades to stop taking.";

  return (
    <p className="text-muted mt-3 flex items-start gap-2 text-[13px]">
      <Lightbulb className="text-brand mt-0.5 size-4 shrink-0" />
      {note}
    </p>
  );
}

/** EdgeFlo-style monthly summary: how results spread in R, then the key numbers as a list. */
function MonthSummary(props: { summary: Summary; unit: Unit; curve: number[]; buckets: number[] }) {
  const { summary: s, unit, curve, buckets } = props;
  const maxBucket = Math.max(1, ...buckets);

  const rows: { label: React.ReactNode; value: string; cls?: string }[] = [
    {
      label: (
        <>
          Average trade
          <Term k="averageTrade" />
        </>
      ),
      value: formatIn(s.expectancyR, "R"),
      cls: tone(s.expectancyR),
    },
    {
      label: (
        <>
          Win rate
          <Term k="winRate" />
        </>
      ),
      value: `${s.winRate.toFixed(0)}%`,
    },
    {
      label: (
        <>
          Average win
          <Term k="winVsLoss" />
        </>
      ),
      value: formatIn(s.avgWin, unit),
      cls: tone(s.avgWin),
    },
    { label: "Average loss", value: formatIn(s.avgLoss, unit), cls: tone(s.avgLoss) },
    { label: "Best trade", value: formatIn(s.best, unit), cls: tone(s.best) },
    { label: "Worst trade", value: formatIn(s.worst, unit), cls: tone(s.worst) },
    { label: "Trades", value: `${s.trades} (${s.wins}W · ${s.losses}L)` },
    { label: "Time in trades", value: s.trades ? formatDuration(s.timeTotal) : "-" },
    { label: "Average time in a trade", value: s.trades ? formatDuration(s.timeAvg) : "-" },
    { label: "Winners stayed open", value: s.wins ? formatDuration(s.timeWinAvg) : "-" },
    { label: "Losers stayed open", value: s.losses ? formatDuration(s.timeLossAvg) : "-" },
  ];

  return (
    <section className="border-border bg-surface rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[14px] font-semibold">Monthly summary</h3>
        <span className={cn("tabular text-[18px] font-semibold", tone(s.total))}>
          {formatIn(s.total, unit)}
        </span>
      </div>
      <Sparkline values={curve} />

      <div className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* Results spread in R */}
        <div>
          <p className="text-muted flex items-center text-[11px] font-medium">
            Where your trades ended, in R
            <Term k="distribution" />
          </p>
          <div className="border-border mt-2 flex h-32 items-end gap-1.5 border-b">
            {buckets.map((count, i) => (
              <div key={R_BUCKETS[i].label} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-muted text-[10px]">{count || ""}</span>
                <div
                  className={cn("w-full rounded-t", i < 3 ? "bg-loss/70" : "bg-profit/70")}
                  style={{ height: `${count ? Math.max(6, (count / maxBucket) * 100) : 0}px` }}
                />
              </div>
            ))}
          </div>
          <div className="text-muted mt-1 flex gap-1.5 text-center text-[9px] leading-tight">
            {R_BUCKETS.map((b) => (
              <span key={b.label} className="flex-1">
                {b.label}
              </span>
            ))}
          </div>
        </div>

        {/* The key numbers */}
        <dl className="divide-border divide-y text-[12.5px]">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-1.5">
              <dt className="text-muted flex items-center">{r.label}</dt>
              <dd className={cn("tabular font-semibold", r.cls)}>{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** Week by week: days traded, result and wins / losses, this week marked. */
function WeeklyBreakdown(props: {
  weeks: WeekStats[];
  unit: Unit;
  month: number;
  year: number;
  today: string;
}) {
  const { weeks, unit, month, year, today } = props;
  const monthShort = new Date(year, month, 1).toLocaleString(undefined, { month: "short" });
  const [ty, tm, td] = today.split("-").map(Number);
  const thisMonth = ty === year && tm - 1 === month;
  const best = Math.max(0, ...weeks.map((w) => w.total));

  return (
    <section className="border-border bg-surface rounded-xl border p-4">
      <h3 className="text-[14px] font-semibold">Weekly breakdown</h3>
      <p className="text-muted text-[11.5px]">How each week of the month went.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {weeks
          .filter((w) => w.from > 0)
          .map((w) => {
            const current = thisMonth && td >= w.from && td <= w.to;
            const future = thisMonth && td < w.from;
            return (
              <div
                key={w.index}
                className={cn(
                  "rounded-lg border p-3",
                  current ? "border-foreground/40" : "border-border",
                  future && "opacity-50",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold">
                    {current ? "This week" : `Week ${w.index}`}
                  </p>
                  <span className="text-muted text-[10.5px]">
                    {monthShort} {w.from}
                    {w.to !== w.from && `–${w.to}`}
                  </span>
                </div>
                {w.trades > 0 ? (
                  <>
                    <p className={cn("tabular mt-1.5 text-[16px] font-semibold", tone(w.total))}>
                      {formatIn(w.total, unit)}
                      {w.total > 0 &&
                        w.total === best &&
                        weeks.filter((x) => x.total > 0).length > 1 && (
                          <span className="text-muted ml-1.5 text-[10px] font-medium">
                            best week
                          </span>
                        )}
                    </p>
                    <p className="text-muted mt-0.5 text-[11px]">
                      {w.days} day{w.days > 1 ? "s" : ""} · {w.trades} trade
                      {w.trades > 1 ? "s" : ""} · {w.wins}W {w.trades - w.wins}L
                    </p>
                  </>
                ) : (
                  <p className="text-muted mt-1.5 text-[12px]">
                    {future ? "Still to come" : "No trades"}
                  </p>
                )}
              </div>
            );
          })}
      </div>
    </section>
  );
}

/** The month's running total, trade by trade. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="bg-foreground/[0.05] mt-2 h-px" />;
  const W = 260;
  const H = 40;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / span) * (H - 4) - 2;
  const line = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const up = values.at(-1)! >= 0;
  const color = up ? "var(--color-profit)" : "var(--color-loss)";
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-2 h-10 w-full"
      preserveAspectRatio="none"
      aria-hidden
    >
      <line
        x1={0}
        x2={W}
        y1={y(0)}
        y2={y(0)}
        stroke="currentColor"
        className="text-foreground/15"
        strokeDasharray="3 3"
        vectorEffect="non-scaling-stroke"
      />
      <polygon points={`0,${H} ${line} ${W},${H}`} fill={color} opacity={0.12} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
