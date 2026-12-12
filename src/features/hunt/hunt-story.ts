/**
 * The story behind a Hunt match, in plain words: what happened last time,
 * what is happening now, the plan if you go in, and a short check before you
 * do. The goal is understanding, not just a side-by-side picture: a beginner
 * should see why the setup worked, how it unfolded, and what could go wrong.
 *
 * Every number comes from the saved candles and Hunt's own stop rule (see
 * pastJourney in hunt.ts); nothing is guessed. Pure: tested in
 * hunt-story.test.ts; shown by the Hunt page and the alert card.
 */
import { intervalSpec } from "@/features/market/symbols";
import { formatMoney, formatQuote } from "@/lib/format";
import {
  DEFAULT_STOP,
  huntLevels,
  likelyWinRate,
  stopWords,
  type StopSettings,
  pastJourney,
  rrLabel,
  type HuntMatch,
  type HuntSetup,
  type SetupRecord,
  type Trigger,
} from "./hunt";
import { againstTrend } from "./timeframes";

/** Last time went more than this share of the way to the stop: expect a shake-out. */
const NEAR_STOP = 0.7;
/** A record needs at least this many decided trades before it counts as proof. */
const RECORD_MIN = 5;

/** "about 3 hours" for n candles of this timeframe. */
export function durationText(candles: number, interval: string): string {
  const ms = (intervalSpec(interval)?.ms ?? 0) * candles;
  if (!(ms > 0)) return `${candles} candles`;
  const min = Math.round(ms / 60_000);
  if (min < 60) return `about ${min} minute${min === 1 ? "" : "s"}`;
  const h = Math.round(min / 60);
  if (h < 48) return `about ${h} hour${h === 1 ? "" : "s"}`;
  return `about ${Math.round(h / 24)} days`;
}

/** What the trigger means, in words a beginner understands. */
function triggerText(trigger: Trigger, level: number | undefined, when: "then" | "now"): string {
  const at = level !== undefined ? ` at ${formatQuote(level)}` : "";
  const again = when === "now" ? " again" : "";
  switch (trigger) {
    case "sweep-low":
      return `Price dipped below the recent low${at}${again}, took the stop losses resting there, then closed back above it. Sellers who joined late were trapped.`;
    case "sweep-high":
      return `Price poked above the recent high${at}${again}, took the stop losses resting there, then closed back below it. Buyers who joined late were trapped.`;
    case "break-high":
      return `Price closed above the recent high${at}${again}: buyers pushed through it.`;
    case "break-low":
      return `Price closed below the recent low${at}${again}: sellers pushed through it.`;
    default:
      return when === "now"
        ? "The candles are forming the same shape as your moment."
        : "The candles formed the shape you saved.";
  }
}

export type StoryCheck = {
  /** "ok" agrees, "careful" is a warning, "unknown" Hunt can't tell. */
  state: "ok" | "careful" | "unknown";
  text: string;
};

export type HuntStory = {
  then: string[];
  now: string[];
  plan: string[];
  checks: StoryCheck[];
  /** "3 of 4 checks agree." */
  summary: string;
};

export function huntStory(input: {
  setup: HuntSetup;
  match: Pick<HuntMatch, "entry" | "stop" | "target" | "score" | "level" | "higher" | "time"> &
    Partial<Pick<HuntMatch, "bars">>;
  /** The setup's record before this match (setupRecord). */
  record?: Pick<SetupRecord, "wins" | "losses">;
  /** Your usual risk in dollars (0 or less: amounts left out). */
  riskUsd: number;
  minRR: number;
  /** Your stop setting (Hunt page); default: beyond the sweep wick. */
  stop?: StopSettings;
}): HuntStory {
  const { setup, match, record, riskUsd, minRR } = input;
  const stopSettings = input.stop ?? DEFAULT_STOP;
  const long = setup.direction === "long";
  const way = long ? "up" : "down";
  const picture = setup.source === "picture" || !setup.bars.length;
  const journey = pastJourney(setup, stopSettings);

  // ---- Then
  const then: string[] = [];
  if (picture) {
    then.push(`From your picture: ${triggerText(setup.trigger, setup.level, "then")}`);
  } else {
    then.push(triggerText(setup.trigger, setup.level, "then"));
  }
  if (journey) {
    if (journey.bestR > 0) {
      then.push(
        `From the close of that candle, price went ${way} as far as ${rrLabel(journey.bestR)} with your stop, after the spread, in ${journey.candlesToBest} candle${journey.candlesToBest === 1 ? "" : "s"} (${durationText(journey.candlesToBest, setup.interval)}).`,
      );
      if (journey.candlesTo1R)
        then.push(
          `It covered the risk (1:1) after ${journey.candlesTo1R} candle${journey.candlesTo1R === 1 ? "" : "s"}.`,
        );
      const pct = Math.round(journey.closestToStop * 100);
      then.push(
        pct < 10
          ? "It barely moved against you on the way."
          : `On the way it went ${pct}% of the way toward the stop before turning.`,
      );
      if (journey.stopHit)
        then.push(
          "Afterwards it turned back and would have hit the stop, so taking profit at the target mattered.",
        );
    } else {
      then.push("Price went against it and would have hit the stop first.");
    }
  } else if (setup.movePct !== undefined) {
    then.push(`Price went ${setup.movePct}% ${way} in the candles after.`);
  }

  // ---- Now
  const now: string[] = [triggerText(setup.trigger, match.level, "now")];
  if (!picture) now.push(`The last 30 candles look ${match.score}% like your moment.`);
  if (match.higher) {
    const h = match.higher;
    now.push(
      h.trend === "sideways"
        ? `The ${h.label} chart is moving sideways, with no clear trend either way.`
        : `The ${h.label} chart is trending ${h.trend}, ${againstTrend(setup.direction, h.trend) ? "against this trade" : "the same way as this trade"}.`,
    );
  }

  // ---- Plan (matches saved before Hunt filled in levels have none: no plan)
  const plan: string[] = [];
  // With the candles Hunt saw, the plan follows your current stop setting, so
  // its words and numbers always agree; older matches keep their saved levels.
  const levels =
    match.entry !== undefined && match.bars?.length
      ? huntLevels(setup, match.bars, match.entry, stopSettings)
      : undefined;
  const entry = match.entry;
  const stop = levels?.stop ?? match.stop;
  const target = levels?.target ?? match.target;
  const priced = entry !== undefined && stop !== undefined && target !== undefined;
  const risk = priced ? Math.abs(entry - stop) : 0;
  const rr = priced && risk > 0 ? Math.round((Math.abs(target - entry) / risk) * 10) / 10 : 0;
  if (priced && rr > 0) {
    const stopPct = entry > 0 ? (risk / entry) * 100 : 0;
    plan.push(
      `${long ? "Buy" : "Sell"} near ${formatQuote(entry)}.`,
      `Stop at ${formatQuote(stop)}, ${stopWords(stopSettings, setup)}${stopSettings.rule === "fixed" ? "" : ` (${stopPct.toFixed(2)}% away)`}.`,
      `Target ${formatQuote(target)}, ${rr}× the risk.`,
    );
  }
  if (riskUsd > 0 && rr > 0)
    plan.push(
      `On your usual risk: lose about ${formatMoney(riskUsd)} at the stop, make about ${formatMoney(riskUsd * rr)} at the target.`,
    );

  // ---- Checks
  const checks: StoryCheck[] = [];
  if (match.higher) {
    checks.push(
      match.higher.trend === "sideways"
        ? {
            state: "unknown",
            text: `The ${match.higher.label} trend is sideways: no help either way.`,
          }
        : againstTrend(setup.direction, match.higher.trend)
          ? { state: "careful", text: `The ${match.higher.label} trend is against this trade.` }
          : { state: "ok", text: `The ${match.higher.label} trend agrees.` },
    );
  } else {
    checks.push({
      state: "unknown",
      text: "Hunt couldn't read the bigger trend: check it yourself.",
    });
  }
  if (journey) {
    checks.push(
      journey.bestR >= minRR || !(minRR > 0)
        ? {
            state: "ok",
            text: `Last time went ${rrLabel(journey.bestR)}, at least your ${rrLabel(minRR)}.`,
          }
        : {
            state: "careful",
            text: `Last time went only ${rrLabel(journey.bestR)}, less than your ${rrLabel(minRR)}.`,
          },
    );
    if (journey.bestR > 0)
      checks.push(
        journey.closestToStop >= NEAR_STOP
          ? {
              state: "careful",
              text: "Last time it nearly hit the stop first: expect a shake-out and keep your stop where it is.",
            }
          : {
              state: "ok",
              text: "On its way to the best point last time, it never came close to the stop.",
            },
      );
  } else {
    checks.push({ state: "unknown", text: "Hunt can't measure last time for this setup." });
  }
  const decided = (record?.wins ?? 0) + (record?.losses ?? 0);
  if (decided >= RECORD_MIN) {
    const likely = likelyWinRate(record!.wins, decided)!;
    checks.push(
      likely >= 0.5
        ? {
            state: "ok",
            text: `Won ${record!.wins} of ${decided} times; likely at least ${Math.round(likely * 100)}%.`,
          }
        : {
            state: "careful",
            text: `Won ${record!.wins} of ${decided} times; likely only ${Math.round(likely * 100)}% or more.`,
          },
    );
  } else {
    checks.push({
      state: "unknown",
      text: decided
        ? `Only ${decided} past result${decided === 1 ? "" : "s"} so far: too few to trust. A smaller size is wise.`
        : "No past results yet: treat this as a test, perhaps with a smaller size.",
    });
  }
  if (journey && journey.bestR > 0)
    checks.push({
      state: "ok",
      text: `Plan to hold for ${durationText(journey.candlesToBest, setup.interval)}, as it took last time.`,
    });

  const judged = checks.filter((c) => c.state !== "unknown" && !c.text.startsWith("Plan to hold"));
  const agree = judged.filter((c) => c.state === "ok").length;
  const summary = judged.length
    ? `${agree} of ${judged.length} checks agree. Not a guarantee: whether to trade is your call.`
    : "Hunt can't judge this one yet. Whether to trade is your call.";

  return { then, now, plan, checks, summary };
}
