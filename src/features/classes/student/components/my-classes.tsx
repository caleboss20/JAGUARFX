/**
 * Every class a student is in, as cards down the left like an inbox (the
 * founder's reference, 18 Dec 2026): whose class it is, its name, what it wants
 * from them now, how far they are, and the next lesson. The open one
 * has its arrow filled and a panel in the class's own colour, and is in full beside the list.
 *
 * Above the cards, the open class's pages, Today, Posts and Messages: the student's side
 * menu, like the mentor's (the founder, 19 Dec 2026). While it shows, Jaguar's own
 * sidebar folds to icons so the two menus don't crowd the page.
 */
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { foldSidebarForMenu } from "@/components/layout/platform-sidebar";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { inColour } from "../class-look";
import type { MentorClass, Student } from "../../shared/rules/class-rules";
import { headlineOf, studentTask, tradesAsked, type StudentTask } from "../student-view";
import { rulesText } from "../../shared/rules/trade-rules";
import { SOFT_CARD } from "../../shared/components/figures";
import { PaneButton } from "../../shared/components/pane-button";
import { Face } from "../../shared/components/face";
import { TradeMarks } from "./trade-marks";
import type { StudentTab } from "./student-home";
import { lessonWhen, shortDay, taskLine } from "../../shared/components/words";

/** One class, with the student as they are in it. */
export type MyClass = {
  cls: MentorClass;
  me: Student;
  isWaiting: boolean;
  mentorPhoto?: string;
  /** As the student sees this class: "#7a5af0". */
  colour: string;
};

const PAGES: { tab: StudentTab; label: string }[] = [
  { tab: "class", label: "Today" },
  { tab: "posts", label: "Posts" },
  { tab: "messages", label: "Messages" },
];

/** The whole column, with the way to join another class. */
export function MyClasses({
  mine,
  openId,
  now,
  example,
  tab,
  onHide,
  children,
}: {
  mine: MyClass[];
  openId: string;
  /** The open class's page. */
  tab: StudentTab;
  now: number;
  example: boolean;
  onHide: (isHidden: boolean) => void;
  /** Under the cards: joining another class. */
  children?: ReactNode;
}) {
  useEffect(() => foldSidebarForMenu(), []);
  return (
    <nav aria-label="Your classes" className="@container">
      <ul aria-label="Class pages" className="mb-5 space-y-0.5">
        {PAGES.map((p) => (
          <li key={p.tab}>
            <Link
              href={addressOf({ at: "learning", classId: openId, tab: p.tab, example })}
              aria-current={p.tab === tab ? "page" : undefined}
              className={cn(
                "flex h-8 items-center rounded-lg px-2.5 text-[13px] transition-colors",
                p.tab === tab
                  ? "bg-surface-raised font-semibold"
                  : "text-muted hover:bg-surface-raised hover:text-foreground font-medium",
              )}
            >
              {p.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">
          {mine.length === 1 ? "Your class" : `Your ${mine.length} classes`}
        </h2>
        <PaneButton side="left" name="classes" isHidden={false} onHide={onHide} />
      </div>
      <ul className="mt-3 grid gap-3 @lg:grid-cols-2">
        {mine.map((m) => (
          <li key={m.cls.id}>
            <ClassLink mine={m} isOpen={m.cls.id === openId} now={now} example={example} />
          </li>
        ))}
      </ul>
      {children && <div className="mt-4">{children}</div>}
    </nav>
  );
}

/** One class. The whole card is the link, so it is easy to hit. */
function ClassLink({
  mine: { cls, me, isWaiting, colour, mentorPhoto },
  isOpen,
  now,
  example,
}: {
  mine: MyClass;
  isOpen: boolean;
  now: number;
  example: boolean;
}) {
  const look = inColour(colour);
  const open = studentTask(cls, me, now);
  const title = headlineOf(open, isWaiting, now).title;
  return (
    <Link
      href={addressOf({ at: "learning", classId: cls.id, example })}
      aria-current={isOpen ? "page" : undefined}
      scroll={false}
      style={look.style}
      className={cn(SOFT_CARD, look.className, "group block h-full p-5")}
    >
      <span className="flex items-center gap-3">
        <Face
          student={{ id: cls.id, name: cls.mentorName, photo: mentorPhoto, trades: [] }}
          className="bg-brand/15 text-brand-ink"
        />
        <span className="text-muted min-w-0 flex-1 text-[13px] leading-snug">
          Your mentor
          <bdi className="block truncate">{cls.mentorName}</bdi>
        </span>
        {/* Filled on the class that is open beside the list. */}
        <span
          aria-hidden
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full transition-colors",
            isOpen
              ? "bg-foreground text-background"
              : "bg-surface-raised dark:bg-surface group-hover:bg-foreground group-hover:text-background",
          )}
        >
          <ArrowUpRight className="size-4" />
        </span>
      </span>
      <span dir="auto" className="mt-4 block truncate text-[17px] font-semibold tracking-tight">
        {cls.name}
      </span>
      <span className="text-muted tabular block text-[12.5px]">
        {lessonWhen(cls, now) ?? "No fixed lesson days"}
      </span>
      {isOpen ? (
        <OpenPanel open={open} title={title} cls={cls} />
      ) : (
        <>
          {cls.about && (
            <span dir="auto" className="text-muted mt-3 line-clamp-2 text-[13px] leading-relaxed">
              {cls.about}
            </span>
          )}
          <span className="tabular mt-3 block text-[13px] font-medium">{title}</span>
          {open && (
            <TradeMarks
              done={open.progress.counted}
              asked={tradesAsked(open.task)}
              className="mt-2 h-3"
            />
          )}
        </>
      )}
    </Link>
  );
}

/**
 * Only the open class has this panel in its colour, which is how it stands out from the
 * others. Before the first assignment it shows the class's rules instead.
 */
function OpenPanel({
  open,
  title,
  cls,
}: {
  open: StudentTask | null;
  title: string;
  cls: MentorClass;
}) {
  const rules = rulesText(cls).length;
  return (
    <span className="bg-brand text-brand-foreground relative mt-4 block overflow-hidden rounded-2xl p-4">
      <Candles className="absolute right-0 bottom-0 h-20 w-16 opacity-45" />
      <span dir="auto" className="relative line-clamp-2 text-[15px] leading-snug font-semibold">
        {open ? open.task.title : title}
      </span>
      <span className="relative block text-[12.5px] font-medium">
        {open ? taskLine(open.task) : "No assignment yet"}
      </span>
      <span className="relative mt-8 flex items-center gap-1.5">
        {open ? (
          <Chip
            big={`${open.progress.counted}/${tradesAsked(open.task)}`}
            small={open.task.chart ? "chart" : "trades"}
          />
        ) : (
          <Chip big={String(rules)} small={rules === 1 ? "rule" : "rules"} />
        )}
        {open && (
          <span className="tabular rounded-full bg-white px-4 py-2 text-[11.5px] leading-tight font-semibold text-black">
            Due
            <span className="block font-normal">{shortDay(open.task.dueAt)}</span>
          </span>
        )}
      </span>
    </span>
  );
}

/** White with black text in both themes, because the panel keeps its colour in both. */
const Chip = ({ big, small }: { big: string; small: string }) => (
  <span className="tabular flex h-12 min-w-12 flex-col items-center justify-center rounded-full bg-white px-2 text-[13px] leading-none font-semibold text-black">
    {big}
    <span className="mt-0.5 block text-[10px] font-normal">{small}</span>
  </span>
);

/** Decoration only, not real prices: x, top of the wick, top of the body, and the body's height. */
const CANDLES = [
  [68, 26, 32, 34],
  [88, 14, 20, 30],
  [108, 4, 10, 36],
] as const;

const Candles = ({ className }: { className: string }) => (
  <svg aria-hidden viewBox="64 0 64 80" fill="currentColor" className={className}>
    {CANDLES.map(([x, wick, top, height]) => (
      <g key={x}>
        <rect x={x + 5} y={wick} width={2} height={height + 12} />
        <rect x={x} y={top} width={12} height={height} rx={2} />
      </g>
    ))}
  </svg>
);
