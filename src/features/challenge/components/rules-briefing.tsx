"use client";
/**
 * The rules, explained before the first trade: every rule on its own card, in
 * plain English, with an example worked out for the trader's own account
 * size. Then a short check: the challenge starts only when the answers are
 * right, like ticking the firm's terms but with understanding.
 *
 * The same cards are shown again from the Trade screen ("Rules").
 */
import { useState } from "react";
import {
  Ban,
  CalendarDays,
  Check,
  Clock,
  Gauge,
  Newspaper,
  Receipt,
  ShieldAlert,
  Target,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { money, type ChallengePreset } from "../rules";

const pct = (size: number, p: number) => (size * p) / 100;

export function RulesCards({ preset, size }: { preset: ChallengePreset; size: number }) {
  const daily = pct(size, preset.dailyLossPct);
  const max = pct(size, preset.maxLossPct);
  const yesterday = size + pct(size, 2);
  const grown = size + pct(size, 5);
  const cards: { icon: typeof Target; title: string; body: React.ReactNode }[] = [
    {
      icon: Target,
      title: `Profit target: ${preset.targets.map((t) => `${t}%`).join(", then ")}`,
      body: (
        <>
          <p>
            {preset.steps === 2 ? "Phase 1: " : ""}make {money(pct(size, preset.targets[0]))} (
            {preset.targets[0]}%), so your balance reaches{" "}
            <b>{money(size + pct(size, preset.targets[0]))}</b>.
            {preset.steps === 2 && (
              <>
                {" "}
                Phase 2 is a fresh {money(size)} account: make {money(pct(size, preset.targets[1]))}{" "}
                ({preset.targets[1]}%).
              </>
            )}
          </p>
          <p>
            It counts on your <b>balance with every trade closed</b>. Open profit doesn&apos;t count
            until you close it. No time limit.
          </p>
        </>
      ),
    },
    {
      icon: Clock,
      title: `Max daily loss: ${preset.dailyLossPct}% (${money(daily)})`,
      body: (
        <>
          <p>
            Each day starts at <b>22:00 London time</b>. Your limit for the day is the higher of
            your balance or equity at that moment, minus {money(daily)}.
          </p>
          <p>
            <b>Open trades count.</b> If your equity touches the limit, even for a second, the
            challenge fails.
          </p>
          <p className="text-muted">
            Example: you ended yesterday at {money(yesterday)}. Today&apos;s limit is{" "}
            {money(yesterday)} − {money(daily)} = <b>{money(yesterday - daily)}</b>. On day 1 it is{" "}
            {money(size)} − {money(daily)} = {money(size - daily)}.
          </p>
        </>
      ),
    },
    {
      icon: ShieldAlert,
      title: `Max loss: ${preset.maxLossPct}% (${money(max)}), ${preset.maxLossType}`,
      body:
        preset.maxLossType === "static" ? (
          <>
            <p>
              Your equity may never reach <b>{money(size - max)}</b>. This line never moves, even
              after you make profit.
            </p>
            <p className="text-muted">
              Example: you grow to {money(grown)}. The line is still {money(size - max)}.
            </p>
          </>
        ) : (
          <>
            <p>
              The line <b>follows your highest balance or equity</b>, {money(max)} below it. It only
              goes up, never down. It starts at {money(size - max)}.
            </p>
            <p className="text-muted">
              Example: you grow to {money(grown)}. The line rises to <b>{money(grown - max)}</b>, so
              giving back {money(max)} from your best point ends the challenge.
            </p>
          </>
        ),
    },
    {
      icon: CalendarDays,
      title: `Minimum trading days: ${preset.minDays}`,
      body: (
        <p>
          You need at least {preset.minDays} different days with a trade opened
          {preset.steps === 2 ? ", in each phase" : ""}. A day runs from 22:00 to 22:00 London time.
          Reaching the target in one day isn&apos;t enough: you pass once you have {preset.minDays}{" "}
          days.
        </p>
      ),
    },
    {
      icon: Newspaper,
      title:
        preset.newsMinutesEachSide > 0
          ? `News: no trading ${preset.newsMinutesEachSide} minutes either side`
          : "News: no restriction in the challenge",
      body:
        preset.newsMinutesEachSide > 0 ? (
          <p>
            No opening or closing trades {preset.newsMinutesEachSide} minutes before and after a big
            (high-impact) news event for that market. US dollar news affects every pair; other news
            affects that currency&apos;s pairs. Stops and targets still work.
          </p>
        ) : (
          <p>
            You may trade through news during the challenge. (Once funded, {preset.firmName} adds a
            10-minute window.)
          </p>
        ),
    },
    {
      icon: Gauge,
      title: `Leverage 1:${preset.leverage}`,
      body: (
        <p>
          Set by {preset.firmName}. It decides how much margin a trade holds, not how much you can
          lose: that still comes from your stop and size.
        </p>
      ),
    },
    {
      icon: Receipt,
      title: `Commission: $${preset.commissionPerLot} per lot`,
      body: (
        <p>
          {preset.firmName} charges ${preset.commissionPerLot} for every lot you trade, opening and
          closing together (indices are free there). It comes off your balance, so it counts toward
          the loss limits and the target. Example: 0.5 lot in and out costs $
          {(preset.commissionPerLot / 2).toFixed(2)}. Jaguar charges it the same way here.
        </p>
      ),
    },
    {
      icon: Ban,
      title: "Not allowed",
      body: (
        <>
          <p>
            Hedging (a buy and a sell open on the same market), martingale, robots, copy trading,
            high-frequency trading and arbitrage.
          </p>
          <p>
            Their &quot;gambling&quot; policy: putting your whole daily loss on one trade, or adding
            risk right into news, can get profits removed after review.
          </p>
        </>
      ),
    },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {cards.map((c) => (
        <div key={c.title} className="border-border bg-surface rounded-lg border p-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold">
            <c.icon className="text-brand-ink size-4 shrink-0" />
            {c.title}
          </p>
          <div className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed">{c.body}</div>
        </div>
      ))}
      <div className="border-border bg-surface-raised rounded-lg border p-4 text-[12.5px] leading-relaxed sm:col-span-2">
        <p className="font-semibold">If you fail, if you pass</p>
        <p className="mt-1">
          Break a loss limit and the challenge ends at once: open trades close and the account
          becomes read-only, like at the firm. At {preset.firmName} that try would have cost{" "}
          <b>{money(preset.fees[size] ?? 0)}</b>. Here you can try again for free.{" "}
          {preset.steps === 2
            ? "Pass Phase 1 and Phase 2 opens; pass Phase 2 and the funded account opens."
            : "Pass and the funded account opens."}{" "}
          Funded accounts keep the same loss limits, with no target.
        </p>
      </div>
    </div>
  );
}

type Question = { q: string; options: string[]; right: number; why: string };

function questions(preset: ChallengePreset, size: number): Question[] {
  const daily = pct(size, preset.dailyLossPct);
  const y = size + pct(size, 2);
  const target = size + pct(size, preset.targets[0]);
  const qs: Question[] = [
    {
      q: `You ended yesterday at ${money(y)}. Where is today's max daily loss limit?`,
      options: [money(y - daily), money(size - daily), money(y - pct(y, preset.dailyLossPct))],
      right: 0,
      why: `The higher of balance or equity at the start of the day (${money(y)}), minus ${preset.dailyLossPct}% of the starting balance (${money(daily)}).`,
    },
    {
      q: `No losses closed today, but one open trade is down ${money(daily)}. What happens?`,
      options: ["The challenge fails: open losses count", "Nothing yet: only closed trades count"],
      right: 0,
      why: "Max daily loss is checked on equity, so open trades count the whole time.",
    },
    {
      q: `Your balance shows ${money(target)} but one trade is still open. Have you passed?`,
      options: ["Not yet: every trade must be closed", "Yes, the target is reached"],
      right: 0,
      why: "The target counts on your balance with every trade closed (and enough trading days).",
    },
  ];
  if (preset.maxLossType === "trailing") {
    const max = pct(size, preset.maxLossPct);
    const best = size + pct(size, 4);
    qs.push({
      q: `Your best point was ${money(best)}. Where is your max loss line now?`,
      options: [money(best - max), money(size - max)],
      right: 0,
      why: `It's trailing: ${money(max)} below your highest balance or equity, and it never comes back down.`,
    });
  }
  // Move the right answer around, so it isn't always the first button.
  return qs.map((q, i) => {
    const k = (i * 2 + 1) % q.options.length;
    const options = [...q.options.slice(k), ...q.options.slice(0, k)];
    return { ...q, options, right: options.indexOf(q.options[q.right]) };
  });
}

/** The short check: every answer right before the challenge can start. */
export function RulesCheck({
  preset,
  size,
  onPassed,
}: {
  preset: ChallengePreset;
  size: number;
  onPassed: (ok: boolean) => void;
}) {
  const qs = questions(preset, size);
  const [answers, setAnswers] = useState<(number | undefined)[]>(() => qs.map(() => undefined));
  const pick = (i: number, a: number) => {
    const next = answers.map((x, j) => (j === i ? a : x));
    setAnswers(next);
    onPassed(next.every((x, j) => x === qs[j].right));
  };
  return (
    <ol className="space-y-3">
      {qs.map((q, i) => {
        const a = answers[i];
        const answered = a !== undefined;
        const right = a === q.right;
        return (
          <li key={q.q} className="border-border bg-surface rounded-lg border p-4">
            <p className="text-[13px] font-semibold">
              {i + 1}. {q.q}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {q.options.map((o, j) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => pick(i, j)}
                  aria-pressed={a === j}
                  className={cn(
                    "rounded-md border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                    a === j
                      ? right
                        ? "border-foreground bg-foreground text-background"
                        : "border-loss bg-loss/10 text-loss"
                      : "border-border hover:bg-foreground/5",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
            {answered && (
              <p
                className={cn(
                  "mt-2 flex items-start gap-1.5 text-[12px]",
                  right ? "text-muted" : "text-loss",
                )}
              >
                {right ? (
                  <Check className="mt-0.5 size-3.5 shrink-0" />
                ) : (
                  <X className="mt-0.5 size-3.5 shrink-0" />
                )}
                <span>
                  {right ? "Right. " : "Not quite. "}
                  {q.why}
                </span>
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
