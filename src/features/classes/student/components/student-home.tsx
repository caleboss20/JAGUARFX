"use client";
/**
 * A student's Class page, the other side of the mentor's dashboard:
 *
 *   [ what to do next, on a banner with a photo ]
 *   [ the assignment ] [ the week, or how a class works before the first trade ]
 *   [ every rule, large and explained ]
 *   [ each trade, and what it broke ]
 *
 * One thing leads: the next step, in the largest type. The look follows the
 * founder's references (a banner with a person, flat cards). Counts come from the
 * same checks as the mentor's page, so both always see the same.
 *
 * Nothing is made up for a real student: a card with nothing to show stays out.
 */
import Image from "next/image";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WARNING, type BannerPicture } from "../class-look";
import { addressOf } from "../../shared/class-places";
import type { MentorClass, Student } from "../../shared/rules/class-rules";
import { deviceTimeZone } from "../../shared/rules/class-time";
import { dashboardOf, type Dashboard } from "../../shared/results/mentor-dashboard";
import { greeting, headlineOf, studentTask, tradesAsked, type StudentTask } from "../student-view";
import { SOFT_CARD } from "../../shared/components/figures";
import { PostsTab } from "./posts-tab";
import { RuleBoard } from "./rule-board";
import { TradeList } from "../../shared/components/trade-list";
import { BarsWithTrades } from "../../shared/components/bar-trades";
import { TradeMarks } from "./trade-marks";
import { shortDay, taskLine } from "../../shared/components/words";

/** The tabs of a class. They are part of the address (class-places.ts). */
export type StudentTab = "class" | "posts" | "messages";

/** The open class: its banner, its tabs, and the one that is picked. */
export function StudentHome({
  cls,
  me,
  now,
  isWaiting = false,
  tab,
  example = false,
  picture,
  before,
  after,
  onTrade,
  notice,
  showTabs = true,
  children,
}: {
  cls: MentorClass;
  me: Student;
  now: number;
  /** The mentor hasn't let them in yet. */
  isWaiting?: boolean;
  tab: StudentTab;
  example?: boolean;
  picture: BannerPicture;
  /** At the left and right edges: the student's settings for this class, and bringing back a side that is hidden. */
  before?: ReactNode;
  after?: ReactNode;
  /** Starts trading for this class. Left out for the example, which opens the plain chart. */
  onTrade?: () => void;
  /** Something to answer, above everything else. */
  notice?: ReactNode;
  /** The tabs up here too: only while the side menu that has them is hidden. */
  showTabs?: boolean;
  /** Under everything else: leaving the class, joining another. */
  children?: ReactNode;
}) {
  return (
    <div className="@container space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div className="flex min-w-0 items-center gap-3">
          {before}
          <div className="min-w-0">
            <h1
              dir="auto"
              className="font-display truncate text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight"
            >
              {cls.name}
            </h1>
            <p className="text-muted mt-1 text-[14px]">
              with <bdi>{cls.mentorName}</bdi>
              {example && ". An example: the people and trades are made up"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showTabs && <Tabs classId={cls.id} tab={tab} example={example} />}
          {after}
        </div>
      </header>
      {notice}
      {tab === "messages" ? (
        <Messages mentorName={cls.mentorName} />
      ) : tab === "posts" && !isWaiting ? (
        <PostsTab cls={cls} now={now} example={example} />
      ) : (
        <Overview {...{ cls, me, now, isWaiting, picture, onTrade, example }} />
      )}
      {children}
    </div>
  );
}

// "Today", the same word as the mentor's first tab: what to do now.
const TAB_NAMES: Record<StudentTab, string> = {
  class: "Today",
  posts: "Posts",
  messages: "Messages",
};

/** Links, so Back works and a tab can be opened by its address. */
function Tabs({ classId, tab, example }: { classId: string; tab: StudentTab; example: boolean }) {
  return (
    <nav aria-label="Class" className="bg-surface-raised flex rounded-full p-1">
      {(Object.keys(TAB_NAMES) as StudentTab[]).map((t) => (
        <Link
          key={t}
          href={addressOf({ at: "learning", classId, tab: t, example })}
          aria-current={t === tab ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors",
            t === tab ? "bg-foreground text-background" : "text-muted hover:text-foreground",
          )}
        >
          {TAB_NAMES[t]}
        </Link>
      ))}
    </nav>
  );
}

/** The place for talking to the mentor (IDEAS.md item 19). It says plainly that it isn't built. */
function Messages({ mentorName }: { mentorName: string }) {
  return (
    <section className={cn(SOFT_CARD, "flex min-h-80 flex-col justify-center p-8 md:p-12")}>
      <h2 className="font-display text-[26px] font-semibold tracking-tight">
        Messages aren&apos;t ready yet
      </h2>
      <p className="text-muted mt-2 max-w-md text-[14.5px] leading-relaxed">
        This is where you and <bdi>{mentorName}</bdi> will write to each other about your trades.
        Until then, keep using the way you already talk.
      </p>
    </section>
  );
}

/** The Class tab. */
function Overview({
  cls,
  me,
  now,
  isWaiting,
  picture,
  onTrade,
  example,
}: {
  cls: MentorClass;
  me: Student;
  now: number;
  isWaiting: boolean;
  picture: BannerPicture;
  onTrade?: () => void;
  example: boolean;
}) {
  const open = useMemo(() => studentTask(cls, me, now), [cls, me, now]);
  const zone = deviceTimeZone();
  const week = useMemo(
    () => dashboardOf([{ cls, students: [me] }], now, zone),
    [cls, me, now, zone],
  );
  const trades = open?.progress.trades ?? [];
  const questions = open?.task.questions ?? cls.questions;
  return (
    <>
      <Banner {...{ open, me, now, isWaiting, picture, onTrade }} />
      <div className="grid gap-5 @2xl:grid-cols-2">
        {open && <TaskCard open={open} now={now} />}
        {trades.length > 0 ? (
          <Week days={week.days} classId={cls.id} example={example} />
        ) : (
          <HowItWorks mentorName={cls.mentorName} />
        )}
        {trades.length === 0 && questions.length > 0 && <Questions questions={questions} />}
      </div>
      <RuleBoard
        title={open ? "The rules for this assignment" : "The class rules"}
        rules={open?.task ?? cls}
        balance={cls.startingBalance}
        now={now}
        zone={zone}
      />
      {open && trades.length > 0 && (
        <section className={cn(SOFT_CARD, "p-6")}>
          <h2 className="text-[15px] font-semibold">Each trade, checked against the rules</h2>
          <div {...WARNING}>
            <TradeList trades={trades.map((trade) => ({ trade, task: open.task }))} />
          </div>
        </section>
      )}
    </>
  );
}

/** The next step, with Jaguar's photo, the student's own picture, or nothing beside it. */
function Banner({
  open,
  me,
  now,
  isWaiting,
  picture,
  onTrade,
}: {
  open: StudentTask | null;
  me: Student;
  now: number;
  isWaiting: boolean;
  picture: BannerPicture;
  onTrade?: () => void;
}) {
  const { title, text } = headlineOf(open, isWaiting, now);
  return (
    <section className="bg-brand text-brand-foreground relative flex min-h-64 overflow-hidden rounded-3xl">
      <div className="relative z-10 flex max-w-[62%] flex-col justify-center p-7 md:p-9">
        <p className="text-[14px] font-medium">
          {greeting(now)}, <bdi>{me.name.split(" ")[0]}</bdi>
        </p>
        <h2 className="font-display tabular mt-1 text-[34px] leading-[1.05] font-semibold tracking-tight text-balance @2xl:text-[46px]">
          {title}
        </h2>
        <p className="mt-2 max-w-sm text-[14.5px] leading-relaxed font-medium">{text}</p>
        {onTrade ? (
          <Button variant="secondary" onClick={onTrade} className="mt-5 h-11 self-start px-6">
            Trade for this class
          </Button>
        ) : (
          <ButtonLink href="/trade" variant="secondary" className="mt-5 h-11 self-start px-6">
            Open the chart
          </ButtonLink>
        )}
      </div>
      {picture.kind === "own" && (
        // eslint-disable-next-line @next/next/no-img-element -- it is in this browser already, so there is nothing to optimise
        <img
          src={picture.src}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-[38%] object-cover"
        />
      )}
      {picture.kind === "jaguar" && (
        <Image
          src="/home/trader.webp"
          alt=""
          width={1000}
          height={1240}
          preload
          // Taller than the banner, so its edge cuts the photo above the waist, where it fades out.
          className="absolute top-5 right-2 h-[138%] w-auto max-w-[46%] object-contain object-top"
        />
      )}
    </section>
  );
}

/** The assignment that is on now, and how much of it is done. */
function TaskCard({ open: { task, progress }, now }: { open: StudentTask; now: number }) {
  const asked = tradesAsked(task);
  return (
    <section className={cn(SOFT_CARD, "flex flex-col p-6")}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 dir="auto" className="text-[15px] font-semibold">
            {task.title}
          </h2>
          <p className="text-muted tabular mt-0.5 text-[13px]">{taskLine(task)}</p>
        </div>
        <span className="bg-brand/15 text-brand-ink tabular shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium">
          {now > task.dueAt ? "Closed" : "Due"} {shortDay(task.dueAt)}
        </span>
      </div>
      <div className="mt-auto pt-8">
        <p className="font-display tabular text-[28px] leading-none font-semibold tracking-tight">
          {progress.counted} of {asked}
        </p>
        <TradeMarks done={progress.counted} asked={asked} className="mt-4 h-8 max-w-80" />
        <p className="text-muted mt-3 text-[13px]">trades that count so far</p>
      </div>
    </section>
  );
}

/** The last seven days: trades that kept the rules, and trades that broke one. */
function Week({
  days,
  classId,
  example,
}: {
  days: Dashboard["days"];
  classId: string;
  example: boolean;
}) {
  const labelOf = (date: string) =>
    new Date(date).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
  return (
    <section className={cn(SOFT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">Your trades in the last 7 days</h2>
      <div className="mt-8">
        <BarsWithTrades
          bars={days.map((d) => ({ ...d, key: d.date, label: labelOf(d.date) }))}
          showWho={false}
          // Their own trade on its chart, with every rule. A real one needs its prices to be
          // drawn; the example's made-up trades get made-up candles, as on the mentor's side.
          hrefOf={(t) =>
            t.trade.prices || example
              ? addressOf({ at: "learning", classId, tab: "class", trade: t.trade.id, example })
              : null
          }
        />
      </div>
    </section>
  );
}

/** For someone who hasn't traded in this class yet: what will happen, in order. */
function HowItWorks({ mentorName }: { mentorName: string }) {
  return (
    <section className={cn(SOFT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">How a class works</h2>
      <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-[14px] leading-relaxed">
        <li>
          <bdi>{mentorName}</bdi> sets an assignment, such as five trades on one market.
        </li>
        <li>You trade it on the chart with paper money, never real money.</li>
        <li>Jaguar checks each trade against the rules and shows you any you broke.</li>
        <li>
          Your mentor sees the trades you make for this class, and nothing else. Your own practice
          stays private. Under Customize you choose whether they can watch a trade while it runs.
        </li>
      </ol>
    </section>
  );
}

/** Shown until the first trade: what to have an answer to before each trade. */
function Questions({ questions }: { questions: string[] }) {
  return (
    <section className={cn(SOFT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">What your mentor asks about each trade</h2>
      <ul className="divide-border mt-2 divide-y">
        {questions.map((q) => (
          <li key={q} dir="auto" className="py-2.5 text-[14px]">
            {q}
          </li>
        ))}
      </ul>
    </section>
  );
}
