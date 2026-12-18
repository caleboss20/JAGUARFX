"use client";
/**
 * Your own safety stop in a challenge, on screen: the form to set it (when
 * you start a challenge, and later on its page), the card on the challenge
 * page, and the small tile on the Trade screen's challenge strip.
 *
 * The idea, in the trader's words: turn the firm's rules into your own
 * system, a little tighter, so one bad day can't end the challenge. The logic
 * lives in ../safety-stop.ts; saving goes through the engine
 * (setChallengeSafety), which also checks the numbers again.
 */
import Link from "next/link";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { setChallengeSafety } from "@/features/trade/paper-engine";
import { money, resetText, type ChallengePreset } from "../rules";
import {
  SUGGESTED_SHARE,
  parsePct,
  safetyProblem,
  suggestedSafety,
  type SafetyLine,
  type SafetyMode,
  type SafetyStop,
} from "../safety-stop";
import type { ChallengeView } from "../use-challenge";

/** What the form holds while you type (text, so a half-typed "3." isn't lost). */
export type SafetyDraft = { daily: string; max: string; mode: SafetyMode };

export function draftFrom(s: Pick<SafetyStop, "dailyPct" | "maxPct" | "mode">): SafetyDraft {
  return { daily: s.dailyPct?.toString() ?? "", max: s.maxPct?.toString() ?? "", mode: s.mode };
}

export function suggestedDraft(preset: ChallengePreset): SafetyDraft {
  return draftFrom(suggestedSafety(preset));
}

/** The numbers to save, or why they can't be (plain words). */
export function readDraft(
  d: SafetyDraft,
  preset: ChallengePreset,
): { stop: Pick<SafetyStop, "dailyPct" | "maxPct" | "mode"> } | { problem: string } {
  const stop = { dailyPct: parsePct(d.daily), maxPct: parsePct(d.max), mode: d.mode };
  const problem =
    safetyProblem(stop, preset) ??
    (stop.dailyPct === undefined && stop.maxPct === undefined
      ? "Set a daily stop, a total stop, or both."
      : null);
  return problem ? { problem } : { stop };
}

const SHARE_TEXT = `${Math.round(SUGGESTED_SHARE * 100)}%`;

/** The form: your daily and total stop beside the firm's, and lock or warn. */
export function SafetyStopFields({
  preset,
  size,
  draft,
  onChange,
}: {
  preset: ChallengePreset;
  size: number;
  draft: SafetyDraft;
  onChange: (d: SafetyDraft) => void;
}) {
  const suggested = suggestedSafety(preset);
  return (
    <div className="space-y-4">
      <PctField
        label="Your daily stop"
        hint="The most you'll lose in one firm day."
        value={draft.daily}
        onChange={(daily) => onChange({ ...draft, daily })}
        firmPct={preset.dailyLossPct}
        size={size}
        suggestedPct={suggested.dailyPct!}
        per=" a day"
      />
      <PctField
        label="Your total stop"
        hint={
          preset.maxLossType === "trailing"
            ? "The most you'll lose in all, counted from your highest balance, like the firm's."
            : "The most you'll lose in all, from the starting balance."
        }
        value={draft.max}
        onChange={(max) => onChange({ ...draft, max })}
        firmPct={preset.maxLossPct}
        size={size}
        suggestedPct={suggested.maxPct!}
        per=" in total"
      />
      <fieldset>
        <legend className="text-[13px] font-semibold">When you reach it</legend>
        <div className="bg-surface-raised mt-2 flex h-10 max-w-md rounded-lg p-1" role="group">
          {(["lock", "warn"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={draft.mode === m}
              onClick={() => onChange({ ...draft, mode: m })}
              className={cn(
                "flex-1 rounded-md text-[13px] font-semibold",
                draft.mode === m ? "bg-surface shadow-sm" : "text-muted hover:text-foreground",
              )}
            >
              {m === "lock" ? "Stop new trades" : "Just warn me"}
            </button>
          ))}
        </div>
        <p className="text-muted mt-2 text-[12.5px] leading-5">
          {draft.mode === "lock"
            ? `New trades and waiting orders wait: until the firm's day resets (${resetText(preset)}) for the daily stop, or until you change it for the total stop. Open trades keep their own stops.`
            : "Jaguar tells you once, clearly, and you decide. Many traders find a lock easier to keep to."}
        </p>
      </fieldset>
    </div>
  );
}

function PctField({
  label,
  hint,
  value,
  onChange,
  firmPct,
  size,
  suggestedPct,
  per,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  firmPct: number;
  size: number;
  suggestedPct: number;
  per: string;
}) {
  const id = useId();
  const pct = parsePct(value);
  const amount = pct !== undefined && Number.isFinite(pct) ? (pct / 100) * size : undefined;
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <p className="text-muted text-[12.5px]">{hint}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="border-border bg-surface focus-within:border-brand flex h-10 w-28 items-center rounded-lg border px-3">
          <input
            id={id}
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="off"
            className="tabular w-full bg-transparent text-[14px] font-semibold outline-none"
          />
          <span className="text-muted text-[13px]">%</span>
        </div>
        <span className="tabular text-[13px]">
          {amount !== undefined ? `${money(amount)}${per}` : "Off"}
        </span>
        <span className="text-muted tabular text-[12.5px]">
          The firm&apos;s limit: {firmPct}% ({money((firmPct / 100) * size)})
        </span>
        {value.trim() !== String(suggestedPct) && (
          <button
            type="button"
            onClick={() => onChange(String(suggestedPct))}
            className="text-brand-ink text-[12.5px] font-medium hover:underline"
          >
            Use {suggestedPct}%
          </button>
        )}
      </div>
    </div>
  );
}

/** "14:32" (today) for when the stop was reached. */
const clock = (t?: number) =>
  t ? new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";

/** The card on the challenge page: your stop, live, with change and switch off. */
export function SafetyStopCard({ v }: { v: ChallengeView }) {
  const [draft, setDraft] = useState<SafetyDraft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (v.status === "failed" || v.status === "passed") return null;
  const stop = v.c.safety;
  const size = v.state.startingBalance;

  const save = () => {
    if (!draft) return;
    const r = readDraft(draft, v.preset);
    if ("problem" in r) return setProblem(r.problem);
    const refused = setChallengeSafety(v.info.id, r.stop);
    if (refused) return setProblem(refused);
    setDraft(null);
    setProblem(null);
  };

  return (
    <section
      id="safety-stop"
      className="border-border bg-surface scroll-mt-4 rounded-lg border p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-[14px] font-semibold">Your safety stop</h2>
          <p className="text-muted mt-1 text-[12.5px] leading-5">
            Most traders don&apos;t fail a challenge because their strategy is bad. They break a
            rule on one bad day, before their edge has time to work. Your own stop, a little tighter
            than {v.preset.firmName}&apos;s, keeps you in the game. The firm&apos;s rules still
            apply as well.
          </p>
        </div>
        {!draft && stop && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDraft(draftFrom(stop))}
              className="border-border hover:bg-foreground/5 h-8 rounded-md border px-3 text-[12.5px] font-medium"
            >
              Change
            </button>
            <button
              type="button"
              onClick={() => setChallengeSafety(v.info.id, null)}
              className="text-muted hover:text-foreground h-8 rounded-md px-2 text-[12.5px] font-medium"
            >
              Switch off
            </button>
          </div>
        )}
      </div>

      {draft ? (
        <div className="mt-4">
          <SafetyStopFields
            preset={v.preset}
            size={size}
            draft={draft}
            onChange={(d) => {
              setDraft(d);
              setProblem(null);
            }}
          />
          {problem && (
            <p role="alert" className="text-loss mt-3 text-[12.5px]">
              {problem}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={save}
              className="bg-foreground text-background h-9 rounded-lg px-4 text-[13px] font-semibold"
            >
              Save my stop
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setProblem(null);
              }}
              className="text-muted hover:text-foreground h-9 rounded-lg px-3 text-[13px] font-medium"
            >
              Cancel
            </button>
          </div>
          <p className="text-muted mt-3 text-[12px]">
            Saving starts it fresh: anything reached before is cleared and checked again at the next
            price.
          </p>
        </div>
      ) : stop && v.safety ? (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {v.safety.daily && (
              <StopMeter
                label={`Daily stop · ${stop.dailyPct}%`}
                line={v.safety.daily}
                firmLeft={v.check.dailyLeft}
              />
            )}
            {v.safety.max && (
              <StopMeter
                label={`Total stop · ${stop.maxPct}%`}
                line={v.safety.max}
                firmLeft={v.check.maxLeft}
              />
            )}
          </div>
          {v.safety.holding ? (
            <p className="bg-foreground/5 rounded-md px-3 py-2 text-[12.5px] leading-5">
              <span className="font-semibold">
                You reached your {v.safety.holding === "daily" ? "daily" : "total"} stop
                {stop.hitAt ? ` at ${clock(stop.hitAt)}` : ""}.
              </span>{" "}
              <span className="text-muted">
                {stop.mode === "warn"
                  ? "You chose to be warned only. Stopping here is what keeps a challenge alive."
                  : v.safety.holding === "daily"
                    ? `New trades wait until the firm's day resets (${resetText(v.preset)}).`
                    : "New trades wait. Take a break, review your trades, then change or switch off the stop when you're ready."}
              </span>
            </p>
          ) : (
            <p className="text-muted text-[12.5px]">
              {stop.mode === "lock"
                ? "When you reach it, new trades wait. Open trades keep their own stops."
                : "When you reach it, Jaguar warns you once. You decide."}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-[13px]">
            Jaguar suggests <b className="tabular">{suggestedSafety(v.preset).dailyPct}% a day</b>{" "}
            and <b className="tabular">{suggestedSafety(v.preset).maxPct}% in total</b>:{" "}
            {SHARE_TEXT} of the firm&apos;s limits, so a slipped stop or a news spike can&apos;t end
            it.
          </p>
          <button
            type="button"
            onClick={() => setDraft(suggestedDraft(v.preset))}
            className="bg-foreground text-background h-9 rounded-lg px-4 text-[13px] font-semibold"
          >
            Set my safety stop
          </button>
        </div>
      )}
    </section>
  );
}

function StopMeter({
  label,
  line,
  firmLeft,
}: {
  label: string;
  line: SafetyLine;
  firmLeft: number;
}) {
  const share = line.limit > 0 ? Math.min(1, line.used / line.limit) : 0;
  return (
    <div className="border-border rounded-md border px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-medium">{label}</span>
        <span className="tabular text-muted text-[12px]">
          {money(line.used)} of {money(line.limit)} used
        </span>
      </div>
      <div className="bg-surface-raised mt-2 h-1.5 overflow-hidden rounded-full">
        <div
          className="bg-loss h-full rounded-full transition-[width]"
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className="tabular text-muted mt-1.5 text-[11.5px]">
        Stops at {money(line.floor)} equity · the firm&apos;s limit is {money(firmLeft)} away
      </p>
    </div>
  );
}

/** The small tile on the Trade screen's challenge strip: the stop with the least room left. */
export function SafetyStopTile({ v }: { v: ChallengeView }) {
  const href = `/challenges/${v.info.id}#safety-stop`;
  const s = v.safety;
  const lines = [s?.daily, s?.max].filter((l): l is SafetyLine => !!l);
  if (!s || lines.length === 0)
    return (
      <Link
        href={href}
        className="text-muted hover:text-foreground flex shrink-0 items-center px-2 text-[11.5px] font-medium whitespace-nowrap underline-offset-2 hover:underline"
      >
        Add your safety stop
      </Link>
    );
  const nearest = lines.reduce((a, b) => (b.limit - b.used < a.limit - a.used ? b : a));
  const share = nearest.limit > 0 ? Math.min(1, nearest.used / nearest.limit) : 0;
  const value = s.holding ? "Reached" : `${money(Math.max(0, nearest.limit - nearest.used))} left`;
  return (
    <Link
      href={href}
      title={`Your own safety stop: ${value}. Set by you, tighter than the firm's limit.`}
      className="border-border hover:bg-foreground/5 flex max-w-[170px] min-w-[120px] flex-1 flex-col justify-center gap-1 rounded-md border border-dashed px-2.5 py-1"
    >
      <span className="truncate text-[11px] font-medium">Your stop</span>
      <div className="flex items-center gap-2">
        <div className="bg-surface-raised h-1 flex-1 overflow-hidden rounded-full">
          <div className="bg-loss h-full rounded-full" style={{ width: `${share * 100}%` }} />
        </div>
        <span
          className={cn(
            "tabular text-[10.5px] whitespace-nowrap",
            s.holding ? "text-foreground font-semibold" : "text-muted",
          )}
        >
          {value}
        </span>
      </div>
    </Link>
  );
}
