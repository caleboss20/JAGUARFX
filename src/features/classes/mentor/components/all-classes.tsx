"use client";
/**
 * The mentor's dashboard: one number to act on, the week's figures, who to see
 * first and every class. Until a student joins there is nothing to count, so
 * it shows the next lesson and the classes only.
 */
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import type { Progress } from "../../shared/rules/class-rules";
import { cityOf, deviceTimeZone, nextLesson, soonestLesson } from "../../shared/rules/class-time";
import {
  dashboardOf,
  type ClassGroup,
  type Dashboard,
  type GroupProgress,
} from "../../shared/results/mentor-dashboard";
import { BREAK_TEXT } from "../../shared/rules/trade-rules";
import { Figures, FLAT_CARD } from "../../shared/components/figures";
import { OpenNowCard } from "./open-now-card";
import { RuleList } from "./rule-list";
import { Face, TradingNow } from "../../shared/components/face";
import { BarsWithTrades } from "../../shared/components/bar-trades";
import {
  clockTime,
  lessonLine,
  shortDay,
  studentCount,
  taskLine,
} from "../../shared/components/words";

const weekday = (date: string) =>
  new Date(date).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

/** The rest are one click away, in their class. */
const SEE_FIRST = 4;

/** @param example the made-up classes, so nothing here can be changed or saved */
export function AllClasses({
  groups,
  now,
  example = false,
}: {
  groups: ClassGroup[];
  now: number;
  example?: boolean;
}) {
  const d = useMemo(() => dashboardOf(groups, now, deviceTimeZone()), [groups, now]);
  return (
    <div className="@container space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight">
            Your classes
          </h1>
          <p className="text-muted tabular mt-1 text-[14px]">
            {groups.length} {groups.length === 1 ? "class" : "classes"}, {studentCount(d.students)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink
            href={addressOf({ at: "dashboard", example: !example })}
            variant="ghost"
            className="h-10"
          >
            {example ? "Close example" : "See an example"}
          </ButtonLink>
          {!example && (
            <ButtonLink href={addressOf({ at: "new" })} className="h-10 px-5 font-semibold">
              New class
            </ButtonLink>
          )}
        </div>
      </header>

      <div className="grid gap-5 @2xl:grid-cols-[1fr_260px] @4xl:grid-cols-[1fr_320px]">
        <Lead d={d} />
        <NextLesson groups={groups} now={now} />
      </div>

      {d.students > 0 && (
        <>
          <Figures
            figures={[
              {
                value: String(d.students),
                text: `students in your ${groups.length === 1 ? "class" : `${groups.length} classes`}`,
              },
              {
                value: `${d.finished} of ${d.students}`,
                text: "students finished their assignment",
              },
              { value: String(d.trades), text: "trades students made for those assignments" },
              { value: `${d.clean} of ${d.trades}`, text: "of those trades kept every rule" },
            ]}
          />
          <OpenNowCard groups={groups} now={now} example={example} />
          <div className="grid gap-5 @2xl:grid-cols-2">
            <section className={cn(FLAT_CARD, "p-6")}>
              <h2 className="text-[15px] font-semibold">Trades students made in the last 7 days</h2>
              <div className="mt-8">
                <BarsWithTrades
                  bars={d.days.map((x) => ({ ...x, key: x.date, label: weekday(x.date) }))}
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
              </div>
            </section>
            <SeeFirst d={d} example={example} />
          </div>
        </>
      )}

      <section className="pt-2">
        <h2 className="text-[17px] font-semibold">Your classes</h2>
        <ul className="mt-3 grid gap-5 @2xl:grid-cols-2">
          {d.groups.map((g) => (
            <li key={g.cls.id} className="min-w-0">
              <ClassTile group={g} now={now} example={example} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The one thing to act on, in the largest type on the page. */
function Lead({ d }: { d: Dashboard }) {
  const needs = d.needs.length;
  const [top, bottom] =
    d.students === 0
      ? ["Ready for", "your students"]
      : [needs === 0 ? "Nobody" : studentCount(needs), needs > 1 ? "need you" : "needs you"];
  return (
    <div className="bg-surface-raised flex min-h-52 flex-col justify-between gap-8 rounded-2xl p-6 md:p-7">
      <p className="font-display tabular text-[34px] leading-[1.08] font-semibold tracking-tight md:text-[46px]">
        {top}
        <br />
        {bottom}
      </p>
      <p className="border-border text-muted tabular border-t pt-4 text-[13.5px]">
        {d.students === 0
          ? "Open a class to send students its link and code."
          : d.worst
            ? `Most common mistake: ${BREAK_TEXT[d.worst.kind].toLowerCase()} (${studentCount(d.worst.students)})`
            : "No rules broken so far"}
      </p>
    </div>
  );
}

/** On the mentor's own clock, with the class's beside it when they differ. */
function NextLesson({ groups, now }: { groups: ClassGroup[]; now: number }) {
  const [cls] = soonestLesson(
    groups.map((g) => g.cls),
    now,
  );
  const at = nextLesson(cls.lessons, cls.timeZone, now);
  const moment = (t: number, zone?: string) => `${shortDay(t, zone)} at ${clockTime(t, zone)}`;
  return (
    <div className="bg-brand text-brand-foreground flex flex-col justify-between gap-8 rounded-2xl p-6">
      <p className="text-[18px] leading-snug font-bold">Next lesson</p>
      {at === null ? (
        <p className="text-[14px] leading-relaxed font-medium">
          No fixed lessons. Add days in a class&apos;s settings.
        </p>
      ) : (
        <div className="min-w-0">
          <p className="font-display tabular text-[28px] leading-[1.1] font-bold tracking-tight">
            {shortDay(at)}
            <br />
            {clockTime(at)}
          </p>
          <p dir="auto" className="mt-3 truncate text-[14px] font-semibold">
            {cls.name}
          </p>
          {moment(at) !== moment(at, cls.timeZone) && (
            <p className="tabular mt-0.5 text-[13px] font-medium">
              {moment(at, cls.timeZone)} in {cityOf(cls.timeZone)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Who to write to, each opening on their trades. */
function SeeFirst({ d, example }: { d: Dashboard; example: boolean }) {
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">See these students first</h2>
      {d.needs.length === 0 && (
        <p className="text-muted mt-4 text-[13.5px]">Nobody needs you right now.</p>
      )}
      <ul className="mt-3 space-y-1">
        {d.needs.slice(0, SEE_FIRST).map(({ cls, progress: p }) => (
          <li key={`${cls.id} ${p.student.id}`}>
            <Link
              href={addressOf({ at: "class", classId: cls.id, student: p.student.id, example })}
              className="hover:bg-foreground/5 -mx-3 flex items-center gap-3.5 rounded-xl px-3 py-2.5 transition-colors"
            >
              <Face student={p.student} />
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block truncate text-[14px] font-semibold">
                  {p.student.name}
                </span>
                <span dir="auto" className="text-muted block truncate text-[12.5px]">
                  {cls.name} <TradingNow student={p.student} className="ml-1" />
                </span>
              </span>
              <span className="text-brand-ink shrink-0 text-[12.5px] font-medium">
                {reasonFor(p)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Why this student is on the list, in one line. */
function reasonFor(p: Progress): string {
  const broken = p.trades.find((t) => t.breaks.length > 0);
  return broken ? BREAK_TEXT[broken.breaks[0]] : "Ran out of time";
}

/** One class: its name, how its assignment goes, and the next lesson. */
function ClassTile({
  group: { cls, students, task, progress },
  now,
  example,
}: {
  group: GroupProgress;
  now: number;
  example: boolean;
}) {
  const done = progress.filter((p) => p.standing === "done").length;
  return (
    <Link
      href={addressOf({ at: "class", classId: cls.id, example })}
      className={cn(
        FLAT_CARD,
        "focus-visible:outline-brand flex h-full flex-col p-6 focus-visible:outline-2 focus-visible:outline-offset-2",
      )}
    >
      <span dir="auto" className="truncate text-[18px] font-semibold">
        {cls.name}
      </span>
      <span className="text-muted tabular mt-1 text-[13px] leading-relaxed">
        {studentCount(students.length)}. {lessonLine(cls, now) || "No fixed lessons"}
      </span>
      <span className="border-border mt-5 block space-y-1 border-t pt-4 text-[13.5px]">
        {task ? (
          <>
            <TileRow
              right={`${now > task.dueAt ? "Closed" : "Due"} ${shortDay(task.dueAt, task.timeZone)}`}
            >
              <span dir="auto" className="font-medium">
                {task.title}
              </span>
            </TileRow>
            <TileRow right={students.length > 0 ? `${done} of ${students.length} finished` : ""}>
              <span className="text-muted tabular text-[13px]">{taskLine(task)}</span>
            </TileRow>
          </>
        ) : (
          <span className="text-muted">No assignment set yet</span>
        )}
      </span>
      {students.length > 0 && task && (
        <span
          aria-hidden
          className="bg-foreground/10 mt-4 block h-1.5 overflow-hidden rounded-full"
        >
          <span
            className="bg-foreground block h-full rounded-full"
            style={{ width: `${(done / students.length) * 100}%` }}
          />
        </span>
      )}
      <span className="mt-5 block">
        <RuleList rules={task ?? cls} />
      </span>
    </Link>
  );
}

function TileRow({ right, children }: { right: string; children: ReactNode }) {
  return (
    <span className="flex items-baseline justify-between gap-4">
      <span className="min-w-0 truncate">{children}</span>
      <span className="text-muted tabular shrink-0 text-[13px]">{right}</span>
    </span>
  );
}
