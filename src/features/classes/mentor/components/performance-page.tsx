"use client";
/**
 * Students over time: do they keep the rules more often, and does it pay? The
 * mentor narrows it by class, student, strategy and period, and every number
 * on the page follows. With one student picked, their own story comes after the
 * figures (student-focus.tsx).
 */
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { deviceTimeZone } from "../../shared/rules/class-time";
import type { Student } from "../../shared/rules/class-rules";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import {
  performanceOf,
  strategiesUsed,
  type Change,
  type Performance,
  type Stats,
} from "../../shared/results/performance";
import { Figures, FLAT_CARD } from "../../shared/components/figures";
import { Select } from "../../shared/components/form-field";
import { ResultLine } from "./result-line";
import { StudentFocus, StudentPlaces } from "./student-focus";
import { Face } from "../../shared/components/face";
import { TradeBars } from "../../shared/components/trade-bars";
import { rText, resultColour } from "../../shared/components/words";

const PERIODS = [
  { label: "All time", days: null },
  { label: "Last 90 days", days: 90 },
  { label: "Last 30 days", days: 30 },
];
/** What a list shows for "no filter": never the name of a real choice. */
const ALL = "";

const CHANGE: Record<Change, { text: string; className: string }> = {
  better: { text: "Getting better", className: "font-semibold" },
  steady: { text: "Steady", className: "text-muted" },
  slipping: { text: "Slipping", className: "text-brand-ink font-semibold" },
  tooFew: { text: "Too early to say", className: "text-muted" },
};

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
}: {
  groups: ClassGroup[];
  classId?: string;
  studentId?: string;
  now: number;
  /** Class and student are in the web address, so Back undoes a choice. */
  onPick: (classId?: string, studentId?: string) => void;
}) {
  const [strategy, setStrategy] = useState(ALL);
  const [days, setDays] = useState<number | null>(null);
  const shown = groups.filter((g) => !classId || g.cls.id === classId);
  const students = [
    ...new Map(shown.flatMap((g) => g.students).map((s) => [s.id, s.name])).entries(),
  ].sort((x, y) => x[1].localeCompare(y[1]));
  const strategies = strategiesUsed(shown);
  // A strategy another class uses can't stay picked after changing class.
  const picked = strategies.includes(strategy) ? strategy : ALL;
  const p = performanceOf(
    shown,
    { studentId: studentId ?? null, strategy: picked || null, days },
    now,
    deviceTimeZone(),
  );
  const who = shown.flatMap((g) => g.students).find((s) => s.id === studentId);

  return (
    <div className="@container space-y-5">
      <header className="flex items-center gap-4">
        {who && <Face student={who} className="size-16 text-[20px]" />}
        <div className="min-w-0">
          <h1
            dir="auto"
            className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight"
          >
            {who?.name ?? "Student progress"}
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

      <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4">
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
      </div>

      {p.all.trades === 0 ? (
        <p className={cn(FLAT_CARD, "text-muted px-6 py-14 text-center text-[14px]")}>
          {students.length === 0
            ? "Once students join and trade, you'll see here how they change week by week."
            : "No assignment trades match these choices."}
        </p>
      ) : (
        <Results p={p} who={who} onPick={onPick} />
      )}
    </div>
  );
}

const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

/** Everything below the choices, for the trades they leave. */
function Results({
  p,
  who,
  onPick,
}: {
  p: Performance;
  /** The student picked, if one is. */
  who?: Student;
  onPick: (classId?: string, studentId?: string) => void;
}) {
  const { all } = p;
  const label = (from: string) =>
    new Date(from).toLocaleDateString("en-GB", {
      month: "short",
      timeZone: "UTC",
      ...(p.by === "week" && { day: "numeric" }),
    });
  const periods = p.periods.map((x) => ({ ...x, key: x.from, label: label(x.from) }));
  return (
    <>
      <Figures
        figures={[
          { value: String(all.trades), text: "trades made for assignments" },
          { value: percent(all.kept, all.trades), text: "of those trades kept every rule" },
          { value: percent(all.wins, all.trades), text: "of those trades won" },
          {
            value: all.averageR === null ? "None" : rText(all.averageR, 2),
            text: "average result of a trade, compared with its risk",
            className: resultColour(all.averageR ?? 0),
          },
        ]}
      />
      <div className="grid gap-5 @2xl:grid-cols-2">
        <Panel title={`Are they keeping the rules? Trades each ${p.by}`}>
          <TradeBars bars={periods} />
        </Panel>
        <Panel title="Is it paying off? Results added up, in R">
          <ResultLine points={periods} />
        </Panel>
      </div>
      <StatsTable
        title="By strategy"
        first="Strategy"
        rows={p.strategies.map((s) => ({
          ...s,
          key: s.name,
          head: (
            <span dir="auto" className="font-semibold">
              {s.name}
            </span>
          ),
        }))}
      />
      {who && <StudentFocus key={who.id} trades={p.trades} name={who.name.split(" ")[0]} />}
      {!who && (
        <StatsTable
          title="By student"
          first="Student"
          withChange
          rows={p.students.map((s) => ({
            ...s,
            key: `${s.cls.id} ${s.student.id}`,
            head: (
              <button
                type="button"
                onClick={() => onPick(s.cls.id, s.student.id)}
                className="group flex items-center gap-3 text-left"
              >
                <Face student={s.student} />
                <span>
                  <span dir="auto" className="block font-semibold group-hover:underline">
                    {s.student.name}
                  </span>
                  <span dir="auto" className="text-muted block text-[12.5px]">
                    {s.cls.name}
                  </span>
                </span>
              </button>
            ),
          }))}
        />
      )}
    </>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn(FLAT_CARD, "min-w-0 p-6")}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <div className="mt-8">{children}</div>
    </section>
  );
}

type Row = Stats & { key: string; head: ReactNode; change?: Change };

/** One table for strategies and for students, because the figures are the same. */
function StatsTable({
  title,
  first,
  rows,
  withChange = false,
}: {
  title: string;
  first: string;
  rows: Row[];
  withChange?: boolean;
}) {
  const names = ["Trades", "Kept the rules", "Won", "Average result"];
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="tabular w-full min-w-[560px] text-[13.5px]">
          <thead className="text-muted text-[12.5px]">
            <tr className="border-border border-b">
              <th className="py-2.5 text-left font-medium">{first}</th>
              {names.map((name) => (
                <th key={name} className="py-2.5 pl-4 text-right font-medium">
                  {name}
                </th>
              ))}
              {withChange && <th className="py-2.5 pl-4 text-right font-medium">Rules lately</th>}
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="py-3">{r.head}</td>
                <td className="py-3 pl-4 text-right">{r.trades}</td>
                <td className="py-3 pl-4 text-right">{percent(r.kept, r.trades)}</td>
                <td className="py-3 pl-4 text-right">{percent(r.wins, r.trades)}</td>
                <td
                  className={cn(
                    "py-3 pl-4 text-right font-semibold",
                    resultColour(r.averageR ?? 0),
                  )}
                >
                  {r.averageR === null ? "No stop loss" : rText(r.averageR, 2)}
                </td>
                {withChange && r.change && (
                  <td className={cn("py-3 pl-4 text-right", CHANGE[r.change].className)}>
                    {CHANGE[r.change].text}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
