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
  Scale,
  ShieldAlert,
  Target,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  commissionText,
  feeText,
  leverageText,
  money,
  resetText,
  type ChallengePreset,
} from "../rules";

const pct = (size: number, p: number) => (size * p) / 100;

export function RulesCards({ preset, size }: { preset: ChallengePreset; size: number }) {
  const daily = pct(size, preset.dailyLossPct);
  const max = pct(size, preset.maxLossPct);
  const yesterday = size + pct(size, 2);
  const grown = size + pct(size, 5);
  const instant = preset.steps === 0;
  const closedHigh = preset.trailFrom === "closed-balance";
  const cards: { icon: typeof Target; title: string; body: React.ReactNode }[] = [
    instant
      ? {
          icon: Target,
          title: "No profit target: funded the moment you start",
          body: (
            <>
              <p>
                There is no challenge to pass. The account is funded from your first trade, and you
                keep {preset.rewardSplit} of the profit as a reward.
              </p>
              <p>
                The loss limits below work from day one, and breaking one ends the account. No time
                limit and no minimum days.
              </p>
            </>
          ),
        }
      : {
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
                    Phase 2 is a fresh {money(size)} account: make{" "}
                    {money(pct(size, preset.targets[1]))} ({preset.targets[1]}%).
                  </>
                )}
              </p>
              <p>
                It counts on your <b>balance with every trade closed</b>. Open profit doesn&apos;t
                count until you close it. No time limit.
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
            Each day starts at <b>{resetText(preset)}</b>. Your limit for the day is{" "}
            {preset.dayBaseFrom === "balance"
              ? "your balance at that moment (open trades don't count for the base)"
              : "the higher of your balance or equity at that moment"}
            , minus {money(daily)}.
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
              The line{" "}
              <b>
                {preset.trailFrom === "day-end-balance"
                  ? `follows your highest balance at ${resetText(preset)}`
                  : closedHigh
                    ? "follows your highest balance from closed trades"
                    : "follows your highest balance or equity"}
              </b>
              , {money(max)} below it. It only goes up, never down. It starts at {money(size - max)}
              .
              {preset.trailFrom === "day-end-balance" &&
                " It moves once a day, when the day ends, not while you trade."}
              {closedHigh &&
                " Open profit doesn't move it: it steps up only when a trade closes at a new best balance."}
            </p>
            <p className="text-muted">
              Example:{" "}
              {preset.trailFrom === "day-end-balance"
                ? `a day ends with your balance at ${money(grown)}.`
                : closedHigh
                  ? `you close trades and your balance reaches ${money(grown)}.`
                  : `you grow to ${money(grown)}.`}{" "}
              The line rises to <b>{money(grown - max)}</b>, so giving back {money(max)} from there
              ends the {instant ? "account" : "challenge"}.
            </p>
          </>
        ),
    },
    preset.minDays > 0
      ? {
          icon: CalendarDays,
          title: `Minimum trading days: ${preset.minDays}`,
          body: (
            <p>
              You need at least {preset.minDays} different days with a trade opened
              {preset.steps === 2 ? ", in each phase" : ""}. A day starts at {resetText(preset)}.
              Reaching the target in one day isn&apos;t enough: you pass once you have{" "}
              {preset.minDays} days.
            </p>
          ),
        }
      : {
          icon: CalendarDays,
          title: "Minimum trading days: none",
          body: (
            <p>
              {instant
                ? "Trade whenever you like: there is nothing to pass."
                : "You can pass on your first day, if every other goal is met."}
            </p>
          ),
        },
    ...(preset.consistencyPct
      ? [
          {
            icon: Scale,
            title: `Consistency: best day at most ${preset.consistencyPct}% of your profit`,
            body: (
              <>
                <p>
                  Your most profitable day (closed trades) may be at most {preset.consistencyPct}%
                  of your total profit{instant ? " before you can withdraw a reward" : ""}. It
                  isn&apos;t a broken rule: if one day is too big, you just keep trading until
                  it&apos;s {preset.consistencyPct}% or less.
                </p>
                <p className="text-muted">
                  Example: you make {money(pct(size, 6))} on day 1 and {money(pct(size, 4))} over
                  the next days, {money(pct(size, 10))} in total. Day 1 is 60%, so you need{" "}
                  {money((pct(size, 6) * 100) / preset.consistencyPct)} in total to{" "}
                  {instant ? "withdraw" : "pass"}.
                </p>
              </>
            ),
          },
        ]
      : []),
    {
      icon: Newspaper,
      title:
        instant && preset.newsMinutesFunded
          ? `News: no orders ${preset.newsMinutesFunded} minutes either side`
          : preset.newsMinutesEachSide > 0
            ? `News: no trading ${preset.newsMinutesEachSide} minutes either side`
            : "News: no restriction in the challenge",
      body:
        instant && preset.newsMinutesFunded ? (
          <p>
            It&apos;s a funded account from the start, so no orders {preset.newsMinutesFunded}{" "}
            minutes before and after selected big news (stops and targets included).
          </p>
        ) : preset.newsMinutesEachSide > 0 ? (
          <p>
            No opening or closing trades {preset.newsMinutesEachSide} minutes before and after a big
            (high-impact) news event for that market. US dollar news affects every pair; other news
            affects that currency&apos;s pairs. Stops and targets still work.
          </p>
        ) : (
          <p>
            You may trade through news during the challenge.{" "}
            {preset.newsMinutesFunded
              ? `Once funded, no orders ${preset.newsMinutesFunded} minutes before and after selected big news (stops and targets included).`
              : `(Once funded, ${preset.firmName} adds a 10-minute window.)`}
          </p>
        ),
    },
    {
      icon: Gauge,
      title: `Leverage ${leverageText(preset)}`,
      body: (
        <p>
          Set by {preset.firmName}. It decides how much margin a trade holds, not how much you can
          lose: that still comes from your stop and size.
        </p>
      ),
    },
    {
      icon: Receipt,
      title: `Commission: ${commissionText(preset)}`,
      body: preset.commissionPct ? (
        <p>
          {preset.firmName} charges ${preset.commissionPerLot} per lot on forex, and a share of the
          trade&apos;s value on gold and crypto (
          {commissionText(preset).split(", ").slice(1).join(", ")}), opening and closing together.
          It comes off your balance, so it counts toward the loss limits and the target. Example: 1
          BTC at $90,000 in and out costs about $
          {((90_000 * (preset.commissionPct.crypto ?? 0)) / 100).toFixed(2)}. Jaguar charges it the
          same way here.
        </p>
      ) : (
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
          {preset.firm === "ftmo" ? (
            <>
              <p>
                {instant
                  ? "Robots (EAs) are allowed. A stop loss isn't required, though wise."
                  : "Robots (EAs) and holding over the weekend are allowed in the challenge. A stop loss isn't required, though wise."}
              </p>
              <p>
                Forbidden: anything that couldn&apos;t work on a real account, like exploiting price
                delays or errors, arbitrage, hedging across accounts and high-frequency trading.
                FTMO can remove such trades or close the account.
              </p>
            </>
          ) : (
            <>
              <p>
                Hedging (a buy and a sell open on the same market), martingale, robots, copy
                trading, high-frequency trading and arbitrage.
              </p>
              <p>
                Their &quot;gambling&quot; policy: putting your whole daily loss on one trade, or
                adding risk right into news, can get profits removed after review.
              </p>
            </>
          )}
        </>
      ),
    },
  ];
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {cards.map((c) => (
        <div key={c.title} className="border-border bg-surface rounded-2xl border p-6">
          <p className="flex items-start gap-3 text-[16.5px] leading-snug font-semibold tracking-tight">
            <span className="bg-brand/12 text-brand-ink grid size-9 shrink-0 place-items-center rounded-lg">
              <c.icon className="size-[18px]" />
            </span>
            <span className="pt-1.5">{c.title}</span>
            {c.title}
          </p>
          <div className="mt-4 space-y-3 text-[15px] leading-7">{c.body}</div>
        </div>
      ))}
      <div className="border-border bg-surface-raised rounded-2xl border p-6 text-[15px] leading-7 sm:col-span-2">
        <p className="text-[16.5px] font-semibold tracking-tight">
          {instant ? "If you break a limit" : "If you fail, if you pass"}
        </p>
        <p className="mt-2">
          Break a loss limit and the {instant ? "account" : "challenge"} ends at once: open trades
          close and the account becomes read-only, like at the firm. That try cost{" "}
          <b>{feeText(preset, size)}</b>, and Jaguar counts it the same way. To try again, start a
          new try (its fee is counted too).{" "}
          {instant
            ? ""
            : preset.steps === 2
              ? "Pass Phase 1 and Phase 2 opens; pass Phase 2 and the funded account opens. "
              : "Pass and the funded account opens. "}
          {instant ? "" : "Funded accounts keep the same loss limits, with no target."}
        </p>
      </div>
    </div>
  );
}

type Question = { q: string; options: string[]; right: number; why: string };

function questions(preset: ChallengePreset, size: number): Question[] {
  const daily = pct(size, preset.dailyLossPct);
  const y = size + pct(size, 2);
  const instant = preset.steps === 0;
  const target = size + pct(size, preset.targets[0] ?? 10);
  const qs: Question[] = [
    {
      q: `You ended yesterday at ${money(y)}. Where is today's max daily loss limit?`,
      options: [money(y - daily), money(size - daily), money(y - pct(y, preset.dailyLossPct))],
      right: 0,
      why: `${preset.dayBaseFrom === "balance" ? "Your balance" : "The higher of balance or equity"} at the start of the day (${money(y)}), minus ${preset.dailyLossPct}% of the starting balance (${money(daily)}).`,
    },
    {
      q: `No losses closed today, but one open trade is down ${money(daily)}. What happens?`,
      options: ["The challenge fails: open losses count", "Nothing yet: only closed trades count"],
      right: 0,
      why: "Max daily loss is checked on equity, so open trades count the whole time.",
    },
    instant
      ? {
          q: `Your total profit is ${money(pct(size, 10))} and your best day made ${money(pct(size, 4))}. Can you withdraw a reward?`,
          options: [
            `Not yet: the best day is over ${preset.consistencyPct}% of the profit`,
            "Yes, any profit can be withdrawn",
          ],
          right: 0,
          why: `${money(pct(size, 4))} is 40% of ${money(pct(size, 10))}. Keep trading until no day is more than ${preset.consistencyPct}% of your total profit.`,
        }
      : {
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
      q:
        preset.trailFrom === "day-end-balance"
          ? `Your best balance at the end of a day was ${money(best)}. Where is your max loss line now?`
          : preset.trailFrom === "closed-balance"
            ? `Your best balance after closing a trade was ${money(best)}. Where is your max loss line now?`
            : `Your best point was ${money(best)}. Where is your max loss line now?`,
      options: [money(best - max), money(size - max)],
      right: 0,
      why: `It's trailing: ${money(max)} below your highest ${preset.trailFrom === "day-end-balance" ? "end-of-day balance" : preset.trailFrom === "closed-balance" ? "balance from closed trades" : "balance or equity"}, and it never comes back down.`,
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
    <ol className="space-y-4">
      {qs.map((q, i) => {
        const a = answers[i];
        const answered = a !== undefined;
        const right = a === q.right;
        return (
          <li key={q.q} className="border-border bg-surface rounded-2xl border p-6">
            <p className="text-[16px] leading-snug font-semibold">
              {i + 1}. {q.q}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {q.options.map((o, j) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => pick(i, j)}
                  aria-pressed={a === j}
                  className={cn(
                    "rounded-lg border px-4 py-2.5 text-[14px] font-medium transition-colors",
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
                  "mt-3 flex items-start gap-2 text-[14px] leading-6",
                  right ? "text-muted" : "text-loss",
                )}
              >
                {right ? (
                  <Check className="mt-1 size-4 shrink-0" />
                ) : (
                  <X className="mt-1 size-4 shrink-0" />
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
