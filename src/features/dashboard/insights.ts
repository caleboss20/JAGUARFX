/**
 * The dashboard's "what's happening and what next" logic, all pure functions
 * (tested in insights.test.ts):
 *
 *  - patterns():   plain-English findings from the journal (feelings, setups,
 *                  mistakes, sessions, plan followed or not).
 *  - ruleStreak(): trading days in a row with no rule broken.
 *  - scoreTrend(): the Jaguar Score after each recent trade, and its change.
 *  - attention():  a short to-do list, each item with one place to fix it.
 */
import type { Capture, Review } from "@/features/journal/journal-store";
import { dayKey } from "@/features/journal/journal-stats";
import { resultR, sessionAt } from "@/features/journal/trade-story";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { computeScore, UNLOCK_AT, type ScoreInput, type TradeCheck } from "./jaguar-score";

/** A group needs this many trades before we say anything about it. */
export const MIN_GROUP = 5;
/** Two groups must differ by at least this much (avg R) to be worth a finding. */
const MIN_GAP_R = 0.3;

export type Finding = {
  id: string;
  tone: "good" | "warn";
  /** Short bold lead, e.g. "Calm beats Nervous". */
  title: string;
  text: string;
  /** The trades behind it, newest first. */
  tradeIds: string[];
};

type Group = { key: string; trades: ClosedTrade[]; avgR: number; winRate: number; pnl: number };

/** "😌 Calm" -> "Calm" (the UI shows no emoji). */
export const plainLabel = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "").trim();

const fmtR = (r: number) => `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}R`;
const fmtUsd = (n: number) =>
  `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const newestIds = (ts: ClosedTrade[]) =>
  [...ts].sort((a, b) => b.closedAt - a.closedAt).map((t) => t.id);

function groupBy(trades: ClosedTrade[], keysOf: (t: ClosedTrade) => string[]): Group[] {
  const map = new Map<string, ClosedTrade[]>();
  for (const t of trades) for (const k of keysOf(t)) map.set(k, [...(map.get(k) ?? []), t]);
  return [...map.entries()]
    .filter(([, ts]) => ts.length >= MIN_GROUP)
    .map(([key, ts]) => ({
      key,
      trades: ts,
      avgR: ts.reduce((s, t) => s + resultR(t), 0) / ts.length,
      winRate: (ts.filter((t) => t.pnl > 0).length / ts.length) * 100,
      pnl: ts.reduce((s, t) => s + t.pnl, 0),
    }))
    .sort((a, b) => b.avgR - a.avgR);
}

/** Best vs worst group of one kind, when the gap is big enough to matter. */
function compare(
  id: string,
  groups: Group[],
  words: (best: Group, worst: Group) => { title: string; text: string },
): Finding | undefined {
  if (groups.length < 2) return undefined;
  const best = groups[0];
  const worst = groups[groups.length - 1];
  if (best.avgR - worst.avgR < MIN_GAP_R) return undefined;
  return {
    id,
    tone: worst.avgR < 0 ? "warn" : "good",
    ...words(best, worst),
    tradeIds: newestIds(worst.avgR < 0 ? worst.trades : best.trades),
  };
}

const winPct = (g: Group) => `${Math.round(g.winRate)}%`;

export function patterns(
  trades: ClosedTrade[],
  reviews: Readonly<Record<string, Review>>,
  captures: Readonly<Record<string, Capture>> = {},
): Finding[] {
  const out: (Finding | undefined)[] = [];
  const rev = (t: ClosedTrade) => reviews[t.id];

  // 1. Following the plan (the heart of the Jaguar Score).
  const plan = groupBy(trades, (t) => {
    const f = rev(t)?.followedPlan;
    return f === undefined ? [] : [f ? "followed" : "broke"];
  });
  const followed = plan.find((g) => g.key === "followed");
  const broke = plan.find((g) => g.key === "broke");
  if (followed && broke && followed.avgR - broke.avgR >= MIN_GAP_R) {
    out.push({
      id: "plan",
      tone: "warn",
      title: "Your plan works when you follow it",
      text: `Followed: ${fmtR(followed.avgR)} a trade on average. Not followed: ${fmtR(broke.avgR)} (${broke.trades.length} trades).`,
      tradeIds: newestIds(broke.trades),
    });
  }

  // 2. Feelings at entry.
  out.push(
    compare(
      "feeling",
      groupBy(trades, (t) => {
        const f = rev(t)?.feelingIn;
        return f ? [plainLabel(f)] : [];
      }),
      (b, w) => ({
        title: `${b.key} beats ${w.key}`,
        text: `You win ${winPct(b)} of trades when you feel ${b.key.toLowerCase()} (${fmtR(b.avgR)} average), ${winPct(w)} when you feel ${w.key.toLowerCase()} (${fmtR(w.avgR)}).`,
      }),
    ),
  );

  // 3. Setups (the reasons you gave for entering).
  out.push(
    compare(
      "setup",
      groupBy(trades, (t) => rev(t)?.reasons ?? []),
      (b, w) => ({
        title: `Best setup: ${b.key}`,
        text: `${b.key} averages ${fmtR(b.avgR)} over ${b.trades.length} trades; ${w.key} averages ${fmtR(w.avgR)} over ${w.trades.length}.`,
      }),
    ),
  );

  // 4. The mistake you make most.
  const mistakes = new Map<string, ClosedTrade[]>();
  for (const t of trades)
    for (const m of rev(t)?.mistakes ?? [])
      if (m !== "None") mistakes.set(m, [...(mistakes.get(m) ?? []), t]);
  const [top] = [...mistakes.entries()].sort((a, b) => b[1].length - a[1].length);
  if (top && top[1].length >= 3) {
    const cost = top[1].reduce((s, t) => s + t.pnl, 0);
    out.push({
      id: "mistake",
      tone: "warn",
      title: `Most common mistake: ${top[0]}`,
      text: `${top[1].length} trades${cost < 0 ? `, costing you ${fmtUsd(cost)}` : ""}. Add a box for it to your plan's checklist.`,
      tradeIds: newestIds(top[1]),
    });
  }

  // 5. Where the losses come from (trading session).
  const lossTotal = -trades.filter((t) => t.pnl < 0).reduce((s, t) => s + t.pnl, 0);
  const sessions = groupBy(trades, (t) => [sessionAt(t.openedAt)]);
  const worstSession = [...sessions].sort((a, b) => a.pnl - b.pnl)[0];
  if (worstSession && worstSession.pnl < 0 && lossTotal > 0 && sessions.length > 1) {
    out.push({
      id: "session",
      tone: "warn",
      title: `${worstSession.key} session costs you`,
      text: `${worstSession.trades.length} trades there made ${fmtUsd(worstSession.pnl)} (${fmtR(worstSession.avgR)} average). You could leave it out of your trading hours.`,
      tradeIds: newestIds(worstSession.trades),
    });
  }

  // 6. Trades taken without ticking the checklist.
  const ticked = groupBy(trades, (t) => {
    const p = captures[t.id]?.plan;
    if (!p || p.total === 0) return [];
    return [p.ticked === p.total ? "all" : "some"];
  });
  const all = ticked.find((g) => g.key === "all");
  const some = ticked.find((g) => g.key === "some");
  if (all && some && all.avgR - some.avgR >= MIN_GAP_R) {
    out.push({
      id: "checklist",
      tone: "good",
      title: "Full checklist, better trades",
      text: `Every box ticked: ${fmtR(all.avgR)} a trade. Boxes missed: ${fmtR(some.avgR)}.`,
      tradeIds: newestIds(some.trades),
    });
  }

  return out.filter((f): f is Finding => f !== undefined);
}

/**
 * Trading days in a row (newest backwards) where no trade broke a rule.
 * Days without trades neither add to nor break the streak.
 */
export function ruleStreak(checks: TradeCheck[]): { current: number; best: number } {
  const days = new Map<string, boolean>(); // day -> clean?
  for (const c of [...checks].sort((a, b) => a.trade.openedAt - b.trade.openedAt)) {
    const k = dayKey(c.trade.openedAt);
    days.set(k, (days.get(k) ?? true) && c.issues.length === 0);
  }
  const ordered = [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  let best = 0;
  let run = 0;
  for (const [, clean] of ordered) {
    run = clean ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

const WEEK = 7 * 86_400_000;

export type ScoreTrend = {
  /** The score after each of your recent trades (oldest first, from the 30th trade on). */
  points: number[];
  /** Change since a week ago, or since the score unlocked if that's more recent. */
  change?: number;
  since: "week" | "unlock";
};

/** How the score moved over your last `last` trades. */
export function scoreTrend(input: Omit<ScoreInput, "to">, now: number, last = 20): ScoreTrend {
  // Every closed trade counts (they're all in the past); `now` only sets "a week ago".
  const closes = input.allTrades.map((t) => t.closedAt).sort((a, b) => a - b);
  const from = Math.max(UNLOCK_AT - 1, closes.length - last);
  const points = closes
    .slice(from)
    .map((to) => computeScore({ ...input, to }).score)
    .filter((s): s is number => s !== undefined);
  const current = points.at(-1);
  if (current === undefined) return { points, since: "unlock" };
  const weekAgo = computeScore({ ...input, to: now - WEEK }).score;
  return weekAgo !== undefined
    ? { points, change: current - weekAgo, since: "week" }
    : { points, change: current - points[0], since: "unlock" };
}

export type AttentionItem = {
  id: string;
  tone: "warn" | "info";
  text: string;
  href: string;
  action: string;
};

export type AttentionInput = {
  toReview: number;
  tradesToday: number;
  maxTrades: number;
  lossUsed: number;
  lossLimit: number;
  onBreakUntil?: number;
  hasPlan: boolean;
  planHasHours: boolean;
  openWithoutTarget: number;
  /** Boxes left unticked on the active plan's checklist. */
  boxesLeft: number;
};

/** What needs doing, most urgent first. Nothing here blocks you: it advises. */
export function attention(a: AttentionInput): AttentionItem[] {
  const items: AttentionItem[] = [];
  if (a.lossLimit !== Infinity && a.lossUsed >= a.lossLimit)
    items.push({
      id: "loss-hit",
      tone: "warn",
      text: "You've reached today's loss limit. Best to stop for today.",
      href: "/plan",
      action: "See limits",
    });
  else if (a.lossLimit !== Infinity && a.lossUsed >= a.lossLimit * 0.75)
    items.push({
      id: "loss-near",
      tone: "warn",
      text: `You've used ${Math.round((a.lossUsed / a.lossLimit) * 100)}% of today's loss limit.`,
      href: "/plan",
      action: "See limits",
    });
  if (a.maxTrades !== Infinity && a.tradesToday >= a.maxTrades)
    items.push({
      id: "trades-hit",
      tone: "warn",
      text: `You've taken all ${a.maxTrades} trades your plan allows today.`,
      href: "/plan",
      action: "See limits",
    });
  else if (a.maxTrades !== Infinity && a.tradesToday === a.maxTrades - 1)
    items.push({
      id: "trades-near",
      tone: "info",
      text: "One trade left for today. Make it your best setup.",
      href: "/trade",
      action: "Trade",
    });
  if (a.onBreakUntil)
    items.push({
      id: "break",
      tone: "warn",
      text: `You're on a break after losses in a row, until ${new Date(a.onBreakUntil).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}.`,
      href: "/plan",
      action: "Why",
    });
  if (a.toReview > 0)
    items.push({
      id: "review",
      tone: "info",
      text: `${a.toReview} trade${a.toReview === 1 ? "" : "s"} waiting for your review. It raises your Review and Plan points.`,
      href: "/journal",
      action: "Review",
    });
  if (a.openWithoutTarget > 0)
    items.push({
      id: "no-target",
      tone: "info",
      text: `${a.openWithoutTarget} open trade${a.openWithoutTarget === 1 ? " has" : "s have"} no take profit.`,
      href: "/trade",
      action: "Set one",
    });
  if (!a.hasPlan)
    items.push({
      id: "no-plan",
      tone: "info",
      text: "No plan picked. A plan gives you a checklist and safe limits.",
      href: "/plan",
      action: "Pick one",
    });
  else {
    if (a.boxesLeft > 0)
      items.push({
        id: "boxes",
        tone: "info",
        text: `${a.boxesLeft} box${a.boxesLeft === 1 ? "" : "es"} on your checklist not ticked yet. Tick them before your next entry.`,
        href: "/trade",
        action: "Checklist",
      });
    if (!a.planHasHours)
      items.push({
        id: "hours",
        tone: "info",
        text: "Your plan has no trading hours. Setting them keeps you out of quiet or wild markets.",
        href: "/plan",
        action: "Set hours",
      });
  }
  return items;
}
