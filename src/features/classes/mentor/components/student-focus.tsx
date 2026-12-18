"use client";
/**
 * One student's story on the progress page, for the mentor's next talk with
 * them: then and now, whether the rules pay, the mistakes, and the trades
 * behind it all. Picking a mistake shows only the trades that made it.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { levelDone } from "../../shared/rules/levels";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import { studentLevels, type JudgedTrade } from "../../shared/results/performance";
import {
  focusOn,
  TRADES_TO_COMPARE,
  type Focus,
  type Mistake,
  type Share,
} from "../../shared/results/student-focus";
import { BREAK_TEXT, type Break } from "../../shared/rules/trade-rules";
import { FLAT_CARD } from "../../shared/components/figures";
import { TradeList } from "../../shared/components/trade-list";
import { resultColour, rText } from "../../shared/components/words";

/** Under the name: the student's level in each class on screen, with what is left of it. */
export function StudentPlaces({
  groups,
  studentId,
  now,
}: {
  groups: ClassGroup[];
  studentId: string;
  now: number;
}) {
  return groups
    .filter((g) => g.students.some((s) => s.id === studentId))
    .map((g) => {
      const at = studentLevels(g, now).get(studentId);
      const level = at && g.cls.levels[at.index];
      return (
        <p key={g.cls.id} dir="auto" className="text-muted tabular mt-1 text-[14px]">
          {g.cls.name}
          {at && (
            <>
              ,{" "}
              <span className="text-foreground font-semibold">
                {level?.name ?? "every level finished"}
              </span>
              {level && ` (${levelDone(level, at.done)})`}
            </>
          )}
        </p>
      );
    });
}

/** @param trades one student's, oldest first */
export function StudentFocus({
  trades,
  name,
  hrefOf,
}: {
  trades: JudgedTrade[];
  name: string;
  /** The page with one trade on its chart. */
  hrefOf: (trade: JudgedTrade) => string;
}) {
  const [picked, setPicked] = useState<Break | null>(null);
  const focus = focusOn(trades);
  // Another strategy or period may not have the mistake that was picked.
  const mistake = focus.mistakes.find((m) => m.id === picked);
  const shown = mistake ? trades.filter(({ trade }) => trade.breaks.includes(mistake.id)) : trades;
  return (
    <>
      <div className="grid gap-5 @2xl:grid-cols-2">
        <ThenAndNow halves={focus.halves} name={name} />
        <RulesPay pays={focus.pays} name={name} />
      </div>
      <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className={cn(FLAT_CARD, "p-6 @3xl:sticky @3xl:top-6")}>
          <h2 className="text-[15px] font-semibold">What to talk about</h2>
          {focus.mistakes.length === 0 ? (
            <p className="text-muted mt-3 text-[13.5px]">{name} broke no rule in these trades.</p>
          ) : (
            <>
              <p className="text-muted mt-1 text-[13px]">Pick one to see only those trades.</p>
              <ul className="mt-4 space-y-1.5">
                {focus.mistakes.map((m) => (
                  <li key={m.id}>
                    <MistakeButton
                      mistake={m}
                      most={focus.mistakes[0].times}
                      isPicked={m === mistake}
                      onPick={() => setPicked(m === mistake ? null : m.id)}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className={cn(FLAT_CARD, "min-w-0 p-6")}>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="tabular text-[15px] font-semibold">
              {mistake ? BREAK_TEXT[mistake.id] : "Every trade"}, {shown.length}
            </h2>
            {mistake && (
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="text-[13px] font-semibold underline underline-offset-2"
              >
                Show every trade
              </button>
            )}
          </div>
          <TradeList key={mistake?.id ?? "all"} trades={shown} hrefOf={hrefOf} />
        </section>
      </div>
    </>
  );
}

const percent = ({ kept, trades }: Share) => `${Math.round((kept / trades) * 100)}%`;

/** Their first half against their later half. */
function ThenAndNow({ halves, name }: { halves: Focus["halves"]; name: string }) {
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">Then and now: trades that kept every rule</h2>
      {halves ? (
        <div className="mt-5 grid grid-cols-2 gap-5">
          <Big value={percent(halves.before)} text={`of their first ${halves.before.trades}`} />
          <Big value={percent(halves.after)} text={`of their latest ${halves.after.trades}`} />
        </div>
      ) : (
        <p className="text-muted mt-3 text-[13.5px]">
          It takes {TRADES_TO_COMPARE} trades to see a change in {name}.
        </p>
      )}
    </section>
  );
}

/** What a trade makes on average with the rules kept, and with one broken. */
function RulesPay({ pays, name }: { pays: Focus["pays"]; name: string }) {
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">Do the rules pay? Average result of a trade</h2>
      {pays ? (
        <div className="mt-5 grid grid-cols-2 gap-5">
          <Big
            value={rText(pays.kept, 2)}
            text="with every rule kept"
            className={resultColour(pays.kept)}
          />
          <Big
            value={rText(pays.broken, 2)}
            text="with a rule broken"
            className={resultColour(pays.broken)}
          />
        </div>
      ) : (
        <p className="text-muted mt-3 text-[13.5px]">
          Too few trades that kept the rules, or broke one, to compare them for {name}.
        </p>
      )}
    </section>
  );
}

const Big = ({ value, text, className }: { value: string; text: string; className?: string }) => (
  <div>
    <p className={cn("font-display tabular text-[28px] leading-none font-semibold", className)}>
      {value}
    </p>
    <p className="text-muted tabular mt-2 text-[13px]">{text}</p>
  </div>
);

/** "Risked too much, 7 times, 2 lately", on a bar as long as it is frequent. */
function MistakeButton({
  mistake: m,
  most,
  isPicked,
  onPick,
}: {
  mistake: Mistake;
  most: number;
  isPicked: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isPicked}
      onClick={onPick}
      className={cn(
        "block w-full rounded-xl px-3 py-2.5 text-left transition-colors",
        isPicked ? "bg-foreground/10" : "hover:bg-foreground/5",
      )}
    >
      <span className="tabular flex items-baseline justify-between gap-3 text-[13.5px]">
        <span className="font-semibold">{BREAK_TEXT[m.id]}</span>
        <span className="text-muted shrink-0 text-[12.5px]">
          {m.times} {m.times === 1 ? "time" : "times"}, {m.lately || "none"} lately
        </span>
      </span>
      <span aria-hidden className="bg-foreground/8 mt-2 block h-1.5 rounded-full">
        <span
          className="bg-brand block h-full rounded-full"
          style={{ width: `${(m.times / most) * 100}%` }}
        />
      </span>
    </button>
  );
}
