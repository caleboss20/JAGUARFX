"use client";
/**
 * Analytics (the menu's name since 19 Dec 2026; the address is still view=progress):
 * do students keep the rules more often, and does it pay? The mentor narrows it by
 * class, student, strategy and period, and every number follows. Four key numbers
 * against the period before, one chart with a switch, a breakdown (analytics-parts),
 * then a spreadsheet-like table of every student, or with one student picked, their
 * own story (student-focus.tsx), set against their class.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { deviceTimeZone } from "../../shared/rules/class-time";
import type { Student } from "../../shared/rules/class-rules";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import {
  byDayOrder,
  performanceOf,
  type JudgedTrade,
  type Span,
  strategiesUsed,
  type Performance,
} from "../../shared/results/performance";
import { addressOf } from "../../shared/class-places";
import { FLAT_CARD } from "../../shared/components/figures";
import { Select } from "../../shared/components/form-field";
import { ResultLine } from "./result-line";
import { Breakdown, KeyNumbers, StudentTable } from "./analytics-parts";
import { analyticsOf, rate, type Analytics } from "../../shared/results/analytics";
import { StudentFocus, StudentPlaces } from "./student-focus";
import { Face } from "../../shared/components/face";
import { BarsWithTrades } from "../../shared/components/bar-trades";

const PERIODS = [
  { label: "All time", days: null },
  { label: "Last 90 days", days: 90 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 7 days", days: 7 },
];
/** What a list shows for "no filter": never the name of a real choice. */
const ALL = "";
const SPANS: Span[] = ["day", "week", "month"];

/**
 * The choices at the top. Class and student are in the address, so a link opens the same
 * page.
 */
export function PerformancePage({
  groups,
  classId,
  studentId,
  now,
  onPick,
  example,
  titled = true,
}: {
  groups: ClassGroup[];
  example: boolean;
  /** False inside a class, where the class menu's page title already says Analytics. */
  titled?: boolean;
  classId?: string;
  studentId?: string;
  now: number;
  /** Class and student are in the web address, so Back undoes a choice. */
  onPick: (classId?: string, studentId?: string) => void;
}) {
  const [strategy, setStrategy] = useState(ALL);
  const [days, setDays] = useState<number | null>(null);
  // Until the mentor picks, whatever suits the length of time.
  const [by, setBy] = useState<Span>();
  const shown = groups.filter((g) => !classId || g.cls.id === classId);
  const students = [
    ...new Map(shown.flatMap((g) => g.students).map((s) => [s.id, s.name])).entries(),
  ].sort((x, y) => x[1].localeCompare(y[1]));
  const strategies = strategiesUsed(shown);
  // A strategy another class uses can't stay picked after changing class.
  const picked = strategies.includes(strategy) ? strategy : ALL;
  const filter = { studentId: studentId ?? null, strategy: picked || null, days, by };
  const p = performanceOf(shown, filter, now, deviceTimeZone());
  const a = analyticsOf(shown, filter, now);
  // One student is set against their whole class (or classes) over the same period.
  const everyone = studentId ? analyticsOf(shown, { ...filter, studentId: null }, now).now : null;
  const vs = days === null ? null : `the ${days} days before`;
  const who = shown.flatMap((g) => g.students).find((s) => s.id === studentId);

  return (
    <div className="@container space-y-5">
      {(titled || who) && (
        <header className="flex items-center gap-4">
          {who && <Face student={who} className="size-16 text-[20px]" />}
          <div className="min-w-0">
            <h1
              dir="auto"
              className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight"
            >
              {who?.name ?? "Analytics"}
            </h1>
            {who ? (
              <StudentPlaces groups={shown} studentId={who.id} now={now} />
            ) : (
              <p className="text-muted mt-1 text-[14px]">
                Every assignment trade, judged by the rules it was made under.
              </p>
            )}
          </div>
        </header>
      )}

      <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-5">
        <Select
          id="progress-class"
          label="Class"
          value={classId ?? ALL}
          onChange={(e) => onPick(e.target.value || undefined)}
        >
          <option value={ALL}>All classes</option>
          {groups.map((g) => (
            <option key={g.cls.id} value={g.cls.id}>
              {g.cls.name}
            </option>
          ))}
        </Select>
        <Select
          id="progress-student"
          label="Student"
          value={studentId ?? ALL}
          onChange={(e) => onPick(classId, e.target.value || undefined)}
        >
          <option value={ALL}>Everyone</option>
          {students.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Select
          id="progress-strategy"
          label="Strategy"
          value={picked}
          onChange={(e) => setStrategy(e.target.value)}
        >
          <option value={ALL}>All strategies</option>
          {strategies.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
        <Select
          id="progress-period"
          label="Period"
          value={String(days)}
          onChange={(e) =>
            setDays(PERIODS.find((x) => String(x.days) === e.target.value)?.days ?? null)
          }
        >
          {PERIODS.map((x) => (
            <option key={x.label} value={String(x.days)}>
              {x.label}
            </option>
          ))}
        </Select>
        <Select
          id="progress-by"
          label="One bar for each"
          value={p.by}
          onChange={(e) => setBy(SPANS.find((x) => x === e.target.value))}
        >
          {SPANS.map((x) => (
            <option key={x} value={x}>
              {x[0].toUpperCase() + x.slice(1)}
            </option>
          ))}
        </Select>
      </div>

      {p.all.trades === 0 ? (
        <p className={cn(FLAT_CARD, "text-muted px-6 py-14 text-center text-[14px]")}>
          {students.length === 0
            ? "Once students join and trade, you'll see here how they change week by week."
            : "No assignment trades match these choices."}
        </p>
      ) : (
        <Results
          p={p}
          a={a}
          vs={vs}
          classKept={everyone && rate(everyone.kept, everyone.trades)}
          places={byDayOrder(shown, p.trades)}
          who={who}
          onPick={onPick}
          example={example}
          hrefOf={({ trade, task }) => {
            // The student may be in several classes: the trade's assignment tells which one.
            const its = shown.find(
              (g) =>
                g.cls.assignments.some((a) => a.id === task.id) &&
                g.students.some((s) => s.id === studentId),
            );
            return addressOf({
              at: "trade",
              classId: its?.cls.id ?? "",
              student: studentId ?? "",
              trade: trade.id,
              example,
            });
          }}
        />
      )}
    </div>
  );
}

/** Everything below the choices, for the trades they leave. */
function Results({
  p,
  places,
  who,
  onPick,
  hrefOf,
  example,
  a,
  vs,
  classKept,
}: {
  p: Performance;
  example: boolean;
  a: Analytics;
  /** "the 30 days before", or null for all time. */
  vs: string | null;
  /** The class's rate of kept rules, to set one student against. */
  classKept: number | null;
  /** Their 1st, 2nd, 3rd trade of a day. */
  places: ReturnType<typeof byDayOrder>;
  hrefOf: (trade: JudgedTrade) => string;
  /** The student picked, if one is. */
  who?: Student;
  onPick: (classId?: string, studentId?: string) => void;
}) {
  const [chart, setChart] = useState<"rules" | "results">("rules");
  const label = (from: string) =>
    new Date(from).toLocaleDateString("en-GB", {
      month: "short",
      timeZone: "UTC",
      ...(p.by !== "month" && { day: "numeric" }),
    });
  const periods = p.periods.map((x) => ({ ...x, key: x.from, label: label(x.from) }));
  return (
    <>
      <KeyNumbers a={a} vs={vs} classKept={who ? classKept : undefined} />
      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className={cn(FLAT_CARD, "min-w-0 p-5")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold">
              {chart === "rules"
                ? `Are they keeping the rules? Trades each ${p.by}`
                : "Is it paying off? Results added up, in R"}
            </h2>
            <div
              role="tablist"
              aria-label="Chart"
              className="bg-foreground/5 flex rounded-full p-0.5"
            >
              {(["rules", "results"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={chart === c}
                  onClick={() => setChart(c)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[12.5px] font-medium",
                    chart === c ? "bg-background" : "text-muted hover:text-foreground",
                  )}
                >
                  {c === "rules" ? "Rules kept" : "Results"}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-6">
            {chart === "rules" ? (
              <BarsWithTrades
                bars={periods}
                showWho
                hrefOf={(t) =>
                  addressOf({
                    at: "trade",
                    classId: t.cls.id,
                    student: t.student.id,
                    trade: t.trade.id,
                    example,
                  })
                }
              />
            ) : (
              <ResultLine points={periods} />
            )}
          </div>
          {p.hidden > 0 && (
            <p className="text-muted mt-2 text-[12.5px]">
              The newest {periods.length} {p.by}s. The totals count every trade.
            </p>
          )}
        </section>
        <Breakdown a={a} strategies={p.strategies} byDayOrder={places} />
      </div>
      {who ? (
        <StudentFocus
          key={who.id}
          trades={p.trades}
          name={who.name.split(" ")[0]}
          hrefOf={hrefOf}
        />
      ) : (
        <StudentTable
          rows={a.table}
          hasBefore={a.before !== null}
          onOpen={(r) => onPick(r.cls.id, r.student.id)}
        />
      )}
    </>
  );
}
