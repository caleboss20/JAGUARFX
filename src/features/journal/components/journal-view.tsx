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
import { ChevronLeft, ChevronRight, Lightbulb, X } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { usePaperAccount } from "@/features/trade/paper-engine";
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
  type Unit,
} from "../journal-stats";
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

export function JournalView() {
  const { closed, startingBalance } = usePaperAccount();
  const today = useToday();
  const [monthOffset, setMonthOffset] = useState(0);
  const [unit, setUnit] = useState<Unit>("$");
  const [day, setDay] = useState<string | null>(null);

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

  if (closed.length === 0 || today === null) return <JournalList />;

  const monthName = new Date(year, month, 1).toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });
  const closePreview = () => setDay(null);
  const changeMonth = (by: number) => {
    setMonthOffset((o) => o + by);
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
      </div>

      <CoachNote summary={stats.summary} />
      <RExplainer trade={closed[0]} />

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* Calendar with a week column */}
        <div className="border-border bg-surface rounded-xl border p-2">
          <div className="text-muted grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.1fr)] gap-1 px-0.5 pb-1 text-center text-[11px] font-medium">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
            <span className="inline-flex items-center justify-center">
              Week
              <Term k="heatmap" align="right" />
            </span>
          </div>
          {stats.weeks.map((week, w) => (
            <div
              key={week.index}
              className="grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.1fr)] gap-1 pb-1"
            >
              {stats.grid.slice(w * 7, w * 7 + 7).map((date) => {
                const key = dayKey(date.getTime());
                const d = stats.days.get(key);
                const outside = date.getMonth() !== month;
                const selected = day === key;
                const level = d && !outside ? heatLevel(d.total, stats.maxAbs) : 0;
                const deep = level >= 3; // white text on the deepest shades
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!d || outside}
                    onClick={() => setDay(selected ? null : key)}
                    aria-pressed={selected}
                    aria-label={
                      d
                        ? `${date.toDateString()}: ${d.trades} trade${d.trades > 1 ? "s" : ""} (${d.wins} won, ${d.trades - d.wins} lost), ${formatIn(d.total, unit)}`
                        : date.toDateString()
                    }
                    style={{ background: tint(d?.total ?? 0, level) }}
                    className={cn(
                      "relative flex h-[4.5rem] flex-col rounded-lg p-1.5 text-left transition-shadow",
                      outside && "opacity-30",
                      !d && !outside && "bg-foreground/[0.025]",
                      d && !outside && "hover:ring-foreground/20 cursor-pointer hover:ring-1",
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
                  </button>
                );
              })}
              <div className="bg-foreground/[0.04] flex flex-col justify-center rounded-lg px-2 text-right">
                <span className="text-muted text-[10px]">
                  {week.trades ? `${week.trades} trade${week.trades > 1 ? "s" : ""}` : "—"}
                </span>
                {week.trades > 0 && (
                  <span
                    className={cn("tabular truncate text-[12px] font-semibold", tone(week.total))}
                  >
                    {formatIn(week.total, unit)}
                  </span>
                )}
              </div>
            </div>
          ))}
          {/* Legend: GitHub-style scale for losses and wins */}
          <div className="text-muted flex items-center justify-end gap-1 px-1 pt-1 text-[10px]">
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

        <MonthSummary
          summary={stats.summary}
          unit={unit}
          curve={stats.curve}
          buckets={stats.buckets}
        />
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

function MonthSummary(props: { summary: Summary; unit: Unit; curve: number[]; buckets: number[] }) {
  const { summary: s, unit, curve, buckets } = props;
  const maxBucket = Math.max(1, ...buckets);
  const sideMax = Math.max(s.avgWin, Math.abs(s.avgLoss), 1e-9);

  return (
    <div className="border-border bg-surface flex flex-col gap-4 rounded-xl border p-4">
      {/* Result + growth line */}
      <div>
        <p className="text-muted text-[11px] font-medium">This month</p>
        <p className={cn("tabular text-2xl font-semibold", tone(s.total))}>
          {formatIn(s.total, unit)}
        </p>
        <Sparkline values={curve} />
      </div>

      {/* Win rate + average trade */}
      <div className="grid grid-cols-2 gap-3">
        <Stat
          label={
            <>
              Win rate
              <Term k="winRate" />
            </>
          }
          value={`${s.winRate.toFixed(0)}%`}
          sub={`${s.wins} won · ${s.losses} lost`}
        >
          <div className="bg-loss/25 mt-1.5 h-1.5 overflow-hidden rounded-full">
            <div className="bg-profit h-full" style={{ width: `${s.winRate}%` }} />
          </div>
        </Stat>
        <Stat
          label={
            <>
              Average trade
              <Term k="averageTrade" align="right" />
            </>
          }
          value={formatIn(s.expectancyR, "R")}
          valueClass={tone(s.expectancyR)}
          sub="what one trade earns you"
        />
      </div>

      {/* Average win vs average loss, as two bars */}
      <div className="space-y-1.5 text-[12px]">
        <p className="text-muted flex items-center text-[11px] font-medium">
          Average win vs average loss
          <Term k="winVsLoss" align="right" />
        </p>
        {[
          { label: "Win", v: s.avgWin, bar: "bg-profit" },
          { label: "Loss", v: s.avgLoss, bar: "bg-loss" },
        ].map((row) => (
          <div key={row.label} className="flex items-center gap-2">
            <span className="text-muted w-8">{row.label}</span>
            <div className="bg-foreground/[0.05] h-2 flex-1 overflow-hidden rounded-full">
              <div
                className={cn("h-full rounded-full", row.bar)}
                style={{ width: `${(Math.abs(row.v) / sideMax) * 100}%` }}
              />
            </div>
            <span className={cn("tabular w-20 text-right font-semibold", tone(row.v))}>
              {formatIn(row.v, unit)}
            </span>
          </div>
        ))}
      </div>

      {/* Results spread in R */}
      <div>
        <p className="text-muted flex items-center text-[11px] font-medium">
          Where your trades ended, in R
          <Term k="distribution" align="right" />
        </p>
        <div className="mt-2 flex h-20 items-end gap-1.5">
          {buckets.map((count, i) => (
            <div key={R_BUCKETS[i].label} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-muted text-[10px]">{count || ""}</span>
              <div
                className={cn("w-full rounded-t", i < 3 ? "bg-loss/70" : "bg-profit/70")}
                style={{ height: `${Math.max(count ? 8 : 2, (count / maxBucket) * 52)}px` }}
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

      <div className="border-border grid grid-cols-2 gap-3 border-t pt-3">
        <Stat label="Best trade" value={formatIn(s.best, unit)} valueClass={tone(s.best)} />
        <Stat label="Worst trade" value={formatIn(s.worst, unit)} valueClass={tone(s.worst)} />
      </div>
    </div>
  );
}

function Stat(props: {
  label: React.ReactNode;
  value: string;
  sub?: string;
  valueClass?: string;
  children?: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-muted flex items-center text-[11px] font-medium">{props.label}</p>
      <p className={cn("tabular text-[15px] font-semibold", props.valueClass)}>{props.value}</p>
      {props.children}
      {props.sub && <p className="text-muted mt-0.5 text-[10px]">{props.sub}</p>}
    </div>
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
