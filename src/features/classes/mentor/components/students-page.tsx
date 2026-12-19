"use client";
/**
 * Every student in one place, a card each:
 *
 *   [ Everyone 130 | Needs you 14 | Finished 9 | Waiting 3 ]   [ search ] [ class ] [ level ]
 *   [ card ] [ card ] [ card ] [ card ]
 *
 * Those who need the mentor come first. A card opens that student's results
 * over time. Made for hundreds: names can be searched, and the cards
 * come a screenful at a time. What each card says is worked out in
 * students-list.ts.
 */
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { needsMentor, standingText } from "../../shared/rules/class-rules";
import type { Member } from "../../shared/server/joining";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import { hasWords, isFinished, isNeeding, studentCards, type StudentCard } from "../students-list";
import { useDecide } from "../use-decide";
import { SOFT_CARD } from "../../shared/components/figures";
import { Face, TradingNow } from "../../shared/components/face";
import { shortDay, studentCount } from "../../shared/components/words";

/** Fills a large screen; the rest come in steps of the same size. */
const CARDS_SHOWN = 24;
/** What a list shows for "no filter": never the name of a real choice. */
const ALL = "";

type Show = "all" | "needs" | "done" | "waiting" | "refused";
const INSIDE: { id: Show; label: string; keep: (c: StudentCard) => boolean }[] = [
  { id: "all", label: "Everyone", keep: () => true },
  { id: "needs", label: "Needs you", keep: isNeeding },
  { id: "done", label: "Finished", keep: isFinished },
];
const OUTSIDE: { id: Show; label: string; status: Member["status"] }[] = [
  { id: "waiting", label: "Waiting", status: "waiting" },
  { id: "refused", label: "Refused or removed", status: "refused" },
];
const NOBODY: Record<Show, string> = {
  all: "Nobody here yet.",
  needs: "Nobody needs you right now.",
  done: "Nobody has finished yet.",
  waiting: "Nobody is waiting.",
  refused: "Nobody here.",
};

/**
 * Those who are in come from their trades (`groups`); those waiting or refused only from
 * `members`.
 */
export function StudentsPage({
  groups,
  members,
  now,
  example,
  problem,
  onChanged,
  titled = true,
}: {
  groups: ClassGroup[];
  /** Everyone who asked to join, let in or not. Empty for the example. */
  members: Member[];
  now: number;
  example: boolean;
  /** What went wrong the last time Jaguar looked for students. */
  problem: string | null;
  onChanged: () => Promise<void>;
  /** Off inside a class, where the frame around it already says "Students". */
  titled?: boolean;
}) {
  const [show, setShow] = useState<Show>("all");
  const [typed, setTyped] = useState("");
  const [classId, setClassId] = useState(ALL);
  const [level, setLevel] = useState(ALL);
  const [most, setMost] = useState(CARDS_SHOWN);
  const { failed, busy, choose } = useDecide(onChanged);
  const cards = useMemo(() => studentCards(groups, now), [groups, now]);

  /** Any change of filter starts again from the first screenful. */
  const pick =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setMost(CARDS_SHOWN);
    };

  const inClass = cards.filter((c) => !classId || c.cls.id === classId);
  const levels = [...new Set(inClass.flatMap((c) => c.level ?? []))];
  // A level another class has can't stay picked after changing class.
  const pickedLevel = levels.includes(level) ? level : ALL;
  const found = inClass.filter(
    (c) => hasWords(c.student.name, typed) && (!pickedLevel || c.level === pickedLevel),
  );
  const outside = members.filter(
    (m) => (!classId || m.classId === classId) && hasWords(m.name, typed),
  );
  const tabs = [
    ...INSIDE.map((t) => ({ ...t, count: found.filter(t.keep).length })),
    ...OUTSIDE.map((t) => ({ ...t, count: outside.filter((m) => m.status === t.status).length }))
      // Kept while open, so letting in the last one doesn't take the page away.
      .filter((t) => t.count > 0 || t.id === show),
  ];

  const inside = INSIDE.find((t) => t.id === show);
  const asked = OUTSIDE.find((t) => t.id === show);
  const students = inside ? found.filter(inside.keep) : [];
  const people = asked
    ? outside.filter((m) => m.status === asked.status).sort((x, y) => x.askedAt - y.askedAt)
    : [];
  const total = students.length + people.length;
  const nameOf = (id: string) => groups.find((g) => g.cls.id === id)?.cls.name ?? "";

  return (
    <div className={"@container space-y-5"}>
      <header>
        {titled && (
          <h1 className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight">
            Students
          </h1>
        )}
        <p className="text-muted tabular mt-1 text-[14px]">
          {studentCount(cards.length)}
          {titled && ` in ${groups.length} ${groups.length === 1 ? "class" : "classes"}`}
          {example && ". An example: the people and trades are made up"}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Which students"
          className="bg-surface-raised flex flex-wrap rounded-3xl p-1"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={show === t.id}
              onClick={() => pick(setShow)(t.id)}
              className={cn(
                "tabular rounded-full px-4 py-2.5 text-[13.5px] font-medium transition-colors",
                show === t.id
                  ? "bg-foreground text-background"
                  : "text-muted hover:text-foreground",
              )}
            >
              {t.label} {t.count}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            aria-label="Search by name"
            placeholder="Search by name"
            value={typed}
            maxLength={60}
            onChange={(e) => pick(setTyped)(e.target.value)}
            className={cn(BOX, "w-44")}
          />
          {groups.length > 1 && (
            <Choose label="Class" all="All classes" value={classId} onPick={pick(setClassId)}>
              {groups.map((g) => (
                <option key={g.cls.id} value={g.cls.id}>
                  {g.cls.name}
                </option>
              ))}
            </Choose>
          )}
          {levels.length > 0 && inside && (
            <Choose label="Level" all="All levels" value={pickedLevel} onPick={pick(setLevel)}>
              {levels.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Choose>
          )}
        </div>
      </div>

      {(failed ?? problem) && (
        <p role="alert" className="text-brand-ink text-[13.5px] font-medium">
          {failed ?? problem}
        </p>
      )}

      {total === 0 ? (
        <div className={cn(SOFT_CARD, "px-6 py-14 text-center")}>
          <p className="text-[15px] font-semibold">
            {typed.trim() ? "No student with that name" : NOBODY[show]}
          </p>
          {cards.length === 0 && !typed.trim() && (
            <>
              <p className="text-muted mt-1 text-[13.5px]">
                Open a class to send students its link and code.
              </p>
              <ButtonLink
                href={addressOf({ at: "dashboard", example })}
                variant="secondary"
                className="mt-5 h-10"
              >
                See your classes
              </ButtonLink>
            </>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 @lg:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-4">
          {students.slice(0, most).map((c) => (
            <li key={`${c.cls.id} ${c.student.id}`} className="min-w-0">
              <InsideCard card={c} example={example} />
            </li>
          ))}
          {people.slice(0, most).map((m) => (
            <li key={`${m.classId} ${m.id}`} className={cn(SOFT_CARD, "min-w-0 p-5")}>
              <Who name={m.name} note={nameOf(m.classId)}>
                <Face
                  student={{ id: m.id, name: m.name, photo: m.photo, trades: [] }}
                  className="size-12"
                />
              </Who>
              <p className="text-muted tabular mt-4 text-[13px]">Asked {shortDay(m.askedAt)}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button className="h-9" disabled={busy} onClick={() => choose(m, true)}>
                  {m.status === "waiting" ? "Let in" : "Let in after all"}
                </Button>
                {m.status === "waiting" && (
                  <Button
                    variant="secondary"
                    className="h-9"
                    disabled={busy}
                    onClick={() => choose(m, false)}
                  >
                    Refuse
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {total > most && (
        <div className="text-center">
          <Button variant="secondary" className="h-11" onClick={() => setMost(most + CARDS_SHOWN)}>
            Show {Math.min(CARDS_SHOWN, total - most)} more of {total}
          </Button>
        </div>
      )}
    </div>
  );
}

const BOX =
  "bg-surface-raised focus-visible:outline-brand h-12 rounded-full px-4 text-[13.5px] font-medium focus-visible:outline-2";

/** A dropdown that narrows the cards. */
function Choose({
  label,
  all,
  value,
  onPick,
  children,
}: {
  label: string;
  /** What "no filter" is called. */
  all: string;
  value: string;
  onPick: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onPick(e.target.value)}
      className={cn(BOX, "max-w-48")}
    >
      <option value={ALL}>{all}</option>
      {children}
    </select>
  );
}

/** The face, with the name and the class under it. */
function Who({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <>
      {children}
      <span dir="auto" className="mt-3.5 block truncate text-[15.5px] font-semibold">
        {name}
      </span>
      <span dir="auto" className="text-muted block truncate text-[13px]">
        {note}
      </span>
    </>
  );
}

/** A student who is in: their level, the assignment, and how often they keep the rules. */
function InsideCard({
  card: { cls, student, level, progress, asked, trades, kept },
  example,
}: {
  card: StudentCard;
  example: boolean;
}) {
  const needs = progress && needsMentor(progress.standing);
  return (
    <Link
      href={addressOf({ at: "progress", classId: cls.id, student: student.id, example })}
      className={cn(
        SOFT_CARD,
        "hover:bg-surface-raised dark:hover:bg-foreground/10 focus-visible:outline-brand flex h-full flex-col p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
      )}
    >
      <Who name={student.name} note={cls.name}>
        <Face student={student} className="size-12" />
      </Who>
      <span className="mt-3.5 flex flex-wrap items-center gap-1.5">
        <TradingNow student={student} className="mr-1" />
        {level && <Tag className="bg-brand/15 text-brand-ink">{level}</Tag>}
        {progress && !needs && <Tag className="bg-foreground/8">{standingText(progress)}</Tag>}
      </span>
      <span className="border-border mt-4 block space-y-2 border-t pt-4 text-[13px]">
        <Fact name="Assignment">
          {progress ? `${progress.counted} of ${asked}` : "None set yet"}
        </Fact>
        <Fact name="Kept the rules">
          {trades > 0 ? `${kept} of ${trades} trades` : "No trades yet"}
        </Fact>
        {needs && (
          <span className="text-brand-ink block font-semibold">{standingText(progress)}</span>
        )}
      </span>
    </Link>
  );
}

const Tag = ({ className, children }: { className: string; children: ReactNode }) => (
  <span
    dir="auto"
    className={cn("max-w-full truncate rounded-full px-3 py-1 text-[12px] font-medium", className)}
  >
    {children}
  </span>
);

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <span className="flex items-baseline justify-between gap-3">
    <span className="text-muted">{name}</span>
    <span className="tabular text-right font-medium">{children}</span>
  </span>
);
