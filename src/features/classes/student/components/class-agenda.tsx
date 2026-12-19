/**
 * What is coming up across every class a student is in: the next lessons, in
 * large times on their own clock, and each assignment with its last day. One
 * place, so nobody has to open each class to find out. A class they are still
 * waiting for isn't here: its lessons aren't theirs yet.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { inColour } from "../class-look";
import { addressOf } from "../../shared/class-places";
import { nextLesson, soonestLesson } from "../../shared/rules/class-time";
import { studentTask, tradesAsked, type StudentTask } from "../student-view";
import { SOFT_CARD } from "../../shared/components/figures";
import type { MyClass } from "./my-classes";
import { PaneButton } from "../../shared/components/pane-button";
import { clockTime, shortDay } from "../../shared/components/words";

const INSET = "bg-surface-raised dark:bg-surface rounded-2xl";

export function ClassAgenda({
  mine,
  now,
  example,
  onHide,
  children,
}: {
  mine: MyClass[];
  now: number;
  example: boolean;
  onHide: (isHidden: boolean) => void;
  /** Under the two cards: the open class's levels. */
  children?: ReactNode;
}) {
  const inside = mine.filter((m) => !m.isWaiting);
  const lessons = soonestLesson(
    inside.map((m) => m.cls),
    now,
  ).flatMap((cls) => {
    const look = inColour(inside.find((m) => m.cls === cls)!.colour);
    const at = nextLesson(cls.lessons, cls.timeZone, now);
    return at === null ? [] : [{ cls, at, look }];
  });
  const tasks = inside
    .flatMap(({ cls, me, colour }) => {
      const open = studentTask(cls, me, now);
      return open ? [{ cls, open, colour }] : [];
    })
    .sort((x, y) => x.open.task.dueAt - y.open.task.dueAt);
  return (
    <aside aria-label="Coming up" className="@container">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Coming up</h2>
        <PaneButton side="right" name="what's coming up" isHidden={false} onHide={onHide} />
      </div>
      <div className="grid gap-4 @xl:grid-cols-2">
        <Card title="Next lessons" note="Your clock">
          {lessons.length === 0 ? (
            <Empty>No fixed lesson days. Your mentor will tell you when.</Empty>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {lessons.map(({ cls, at, look }) => (
                <li
                  key={cls.id}
                  style={look.style}
                  className={cn(INSET, look.className, "p-3.5 only:col-span-2")}
                >
                  <p className="text-brand-ink tabular text-[11.5px] font-medium">{shortDay(at)}</p>
                  <p className="tabular mt-2 text-[26px] leading-none font-light tracking-tight">
                    {clockTime(at)}
                  </p>
                  <p dir="auto" className="mt-2 line-clamp-3 text-[12.5px] leading-snug">
                    {cls.name}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="To do">
          {tasks.length === 0 ? (
            <Empty>Nothing yet. Assignments from your mentors will show here.</Empty>
          ) : (
            <ul className="space-y-2">
              {tasks.map(({ cls, open, colour }) => (
                <li key={cls.id} {...inColour(colour)}>
                  <Link
                    href={addressOf({ at: "learning", classId: cls.id, example })}
                    scroll={false}
                    className={cn(INSET, "hover:bg-foreground/10 block p-3.5 transition-colors")}
                  >
                    <span
                      dir="auto"
                      className="line-clamp-2 text-[13.5px] leading-snug font-medium"
                    >
                      {open.task.title}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span dir="auto" className="text-muted min-w-0 truncate text-[12px]">
                        {cls.name}
                      </span>
                      <DueTag open={open} now={now} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {children}
      </div>
    </aside>
  );
}

/** In the class's colour while there is something to do, quiet once it's finished or closed. */
function DueTag({ open: { task, progress }, now }: { open: StudentTask; now: number }) {
  const isDone = progress.counted >= tradesAsked(task);
  const isOver = isDone || now > task.dueAt;
  return (
    <span
      className={cn(
        "tabular shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium",
        isOver ? "bg-foreground/10" : "bg-brand/15 text-brand-ink",
      )}
    >
      {isDone ? "Done" : `${isOver ? "Closed" : "Due"} ${shortDay(task.dueAt)}`}
    </span>
  );
}

const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className={cn(SOFT_CARD, "p-4")}>
    <div className="mb-3 flex items-baseline justify-between gap-2 px-1 pt-1">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {note && <p className="text-muted text-[12px]">{note}</p>}
    </div>
    {children}
  </section>
);

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-muted px-1 pb-1 text-[13px] leading-relaxed">{children}</p>
);
