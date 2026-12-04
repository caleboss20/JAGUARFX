"use client";
/**
 * Apex: the level that should feel completely real.
 *
 * Every rule here copies something real money does to people, and stops the
 * habit that real money punishes. The "why" of each rule is shown to the
 * trader in plain words (the Apex screen and Settings), so nothing feels
 * random.
 *
 *   Getting in        earned: a Wild account alive 30 days, a short check that
 *                     you understand, and a deposit you've earned the right to.
 *   From the start    locked for good. No reset, top-up, delete or way out.
 *   While trading     type the dollars you could lose, 2% max per trade, 5% a
 *                     day max, 15 minutes off after a loss, market orders take
 *                     a moment to fill, news costs more, stops only tighten.
 *   Blown (30% down)  on your record, streak gone, back to Wild, Apex closed
 *                     for 30 days.
 *
 * Pure rules and numbers live here (tested); the engine enforces them.
 */
import { useSyncExternalStore } from "react";

const DAY = 86_400_000;

/** Days your Wild account must have been alive (not blown) to open Apex. */
export const APEX_WILD_DAYS = 30;
/** After a blown Apex account, days before you can open a new one. */
export const APEX_COOLDOWN_DAYS = 30;
/** Apex is blown at 30% down: this share of the start left (and nothing open). */
export const APEX_BLOWN_SHARE = 0.7;
/** The most one trade may risk, % of the balance. */
export const APEX_MAX_RISK_PERCENT = 2;
/** The most you may lose in one day, % of the balance at the start of the day. */
export const APEX_DAILY_LOSS_PERCENT = 5;
/** Minutes off after a losing trade. */
export const APEX_COOL_OFF_MIN = 15;
/** How long a market order takes to fill (ms), like a real broker's delay. */
export const APEX_FILL_DELAY_MS = 1_200;
/** Market orders around big news cost this many times the normal spread. */
export const APEX_NEWS_SPREAD = 3;
/** "Around big news": this many minutes before and after a high-impact report. */
export const APEX_NEWS_WINDOW_MIN = 5;

/** Deposits you can choose. You can't pick more than 10× your Wild balance. */
export const APEX_DEPOSITS = [5_000, 10_000, 25_000, 50_000, 100_000] as const;
export const APEX_DEPOSIT_MULTIPLE = 10;

/** The rules, each with the real-money habit it trains. Shown to the trader. */
export const APEX_RULES = [
  {
    title: "You earn your way in",
    text: `Your Wild account has to stay alive for ${APEX_WILD_DAYS} days first. And the most you can deposit is ${APEX_DEPOSIT_MULTIPLE} times your Wild balance.`,
    why: "People take crazy risks with money they didn't earn (the \"house money effect\"). That's why free paper money feels fake. Apex money is earned.",
  },
  {
    title: "Locked from the first second",
    text: "No reset, no top-up, no delete, no way out. Ever. There's no 3 taps: opening Apex is the lock.",
    why: "A real account can't be reset. Knowing there's no second chance changes every click.",
  },
  {
    title: "Say what this money is in your life",
    text: 'Write what the deposit would really be, like "my rent for a year". Every loss then shows as a share of it.',
    why: 'Your brain files money into boxes ("mental accounting"). "$300" is easy to lose; "a month of my rent" isn\'t.',
  },
  {
    title: "Type what you could lose, every time",
    text: "Before each order you type the dollars you'd lose at your stop. No \"don't ask again\".",
    why: "In real accounts, the pause before clicking is where discipline lives. Typing the number makes you feel it.",
  },
  {
    title: `${APEX_MAX_RISK_PERCENT}% a trade, ${APEX_DAILY_LOSS_PERCENT}% a day`,
    text: `One trade can risk at most ${APEX_MAX_RISK_PERCENT}% of your balance. Lose ${APEX_DAILY_LOSS_PERCENT}% in a day and trading stops until tomorrow. These can't be turned off.`,
    why: "This is how professional and prop-firm traders survive bad days. One bad day should never end you.",
  },
  {
    title: `${APEX_COOL_OFF_MIN} minutes off after a loss`,
    text: `After a losing trade, the next order waits ${APEX_COOL_OFF_MIN} minutes.`,
    why: 'After a loss, people rush to "win it back" (the "break-even effect"). That is revenge trading, the fastest way to blow an account.',
  },
  {
    title: "Stops only get tighter",
    text: "You can move your stop closer to safety, never further away. You can't remove it.",
    why: 'People hold losing trades hoping they come back, and cut winners early (the "disposition effect"). A stop you can\'t widen stops that.',
  },
  {
    title: "Fills like a real broker",
    text: `Market orders take about a second to fill, at whatever the price is then. Around big news (${APEX_NEWS_WINDOW_MIN} minutes either side) the spread is ${APEX_NEWS_SPREAD} times wider.`,
    why: "Real orders don't fill at the exact price you saw, and spreads jump when news hits. Better to learn that here.",
  },
  {
    title: "A statement every month",
    text: "Like a real broker: start balance, end balance, trades, wins, costs. It can't be edited.",
    why: "Seeing the month in one honest line is how you notice a slow leak before it's a flood.",
  },
  {
    title: "Blown at 30% down",
    text: `Lose 30% of your deposit and the account is blown: on your record, your streak starts again, you go back to Wild, and Apex stays closed for ${APEX_COOLDOWN_DAYS} days.`,
    why: "Real traders who lose 30% rarely recover. Apex ends where real accounts usually do.",
  },
] as const;

/** The short check before Apex opens: you must get every one right. */
export const APEX_QUIZ = [
  {
    q: "You lose 30% of your Apex deposit. What happens?",
    options: [
      "I reset it and try again",
      "It's blown: on my record, back to Wild, Apex closed for 30 days",
      "Nothing, it's paper money",
    ],
    answer: 1,
  },
  {
    q: "Your balance is $10,000. What's the most one trade can risk?",
    options: ["$200", "$1,000", "As much as I want"],
    answer: 0,
  },
  {
    q: "You just lost a trade and want to win it back fast. What happens?",
    options: [
      "I can trade straight away",
      `I wait ${APEX_COOL_OFF_MIN} minutes`,
      "I double my size to win it back",
    ],
    answer: 1,
  },
  {
    q: "Price is getting close to your stop. Can you move the stop further away?",
    options: ["Yes, to give it room", "No, stops only get tighter", "Yes, or remove it"],
    answer: 1,
  },
] as const;

// ---------------------------------------------------------------------------
// Getting in
// ---------------------------------------------------------------------------

export type ApexAccess =
  { ok: true; maxDeposit: number } | { ok: false; reason: string; daysLeft?: number };

/**
 * Can you open an Apex account now? Pure: pass in your Wild account (if any),
 * its balance, when your last Apex account was blown (if ever), and whether
 * you already have one in play.
 */
export function apexAccess(opts: {
  wild?: { since: number; blownAt?: number };
  wildBalance: number;
  lastApexBlownAt?: number;
  hasLiveApex: boolean;
  now: number;
}): ApexAccess {
  const { wild, wildBalance, lastApexBlownAt, hasLiveApex, now } = opts;
  if (hasLiveApex) return { ok: false, reason: "You already have an Apex account. One at a time." };
  if (lastApexBlownAt && now - lastApexBlownAt < APEX_COOLDOWN_DAYS * DAY) {
    const daysLeft = Math.ceil((lastApexBlownAt + APEX_COOLDOWN_DAYS * DAY - now) / DAY);
    return {
      ok: false,
      reason: `Your last Apex account was blown. Apex opens again in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
      daysLeft,
    };
  }
  if (!wild || wild.blownAt)
    return { ok: false, reason: "First you need a Wild account that's still alive." };
  const alive = Math.floor((now - wild.since) / DAY);
  if (alive < APEX_WILD_DAYS) {
    const daysLeft = APEX_WILD_DAYS - alive;
    return {
      ok: false,
      reason: `Keep your Wild account alive ${daysLeft} more day${daysLeft === 1 ? "" : "s"}.`,
      daysLeft,
    };
  }
  const maxDeposit = wildBalance * APEX_DEPOSIT_MULTIPLE;
  if (maxDeposit < APEX_DEPOSITS[0])
    return {
      ok: false,
      reason: `Grow your Wild account to $${(APEX_DEPOSITS[0] / APEX_DEPOSIT_MULTIPLE).toLocaleString("en-US")} first: Apex starts at $${APEX_DEPOSITS[0].toLocaleString("en-US")}, and you can deposit up to ${APEX_DEPOSIT_MULTIPLE}× your Wild balance.`,
    };
  return { ok: true, maxDeposit };
}

// ---------------------------------------------------------------------------
// While trading
// ---------------------------------------------------------------------------

/** Why an Apex order is refused right now, or null. Pure. */
export function apexOrderBlock(opts: {
  balance: number;
  /** Net result of trades closed today. */
  todayPnl: number;
  /** When your last losing trade closed. */
  lastLossAt?: number;
  /** What this order loses at its stop ($). */
  lossAtStop: number;
  now: number;
}): string | null {
  const { balance, todayPnl, lastLossAt, lossAtStop, now } = opts;
  const dayStart = balance - todayPnl;
  if (-todayPnl >= (dayStart * APEX_DAILY_LOSS_PERCENT) / 100)
    return `Apex: you've lost ${APEX_DAILY_LOSS_PERCENT}% today. Trading stops until tomorrow. This is what keeps one bad day from ending you.`;
  if (lastLossAt !== undefined) {
    const wait = lastLossAt + APEX_COOL_OFF_MIN * 60_000 - now;
    if (wait > 0)
      return `Apex: ${Math.ceil(wait / 60_000)} min of cool-off left after your loss. Breathe. The urge to win it back is the trap.`;
  }
  const max = (balance * APEX_MAX_RISK_PERCENT) / 100;
  if (lossAtStop > max + 0.005)
    return `Apex: this trade risks $${lossAtStop.toFixed(2)}, over your ${APEX_MAX_RISK_PERCENT}% limit ($${max.toFixed(2)}). Use a smaller size or a closer stop.`;
  return null;
}

/** Is a stop move allowed on Apex? Only toward safety (tighter), never further away. */
export function stopMoveAllowed(side: "buy" | "sell", current: number, next: number) {
  return side === "buy" ? next >= current : next <= current;
}

/** "That's 4% of my rent for a year", or null without a meaning. */
export function lossInLife(loss: number, deposit: number, meaning?: string) {
  if (!meaning?.trim() || loss <= 0 || deposit <= 0) return null;
  const pct = (loss / deposit) * 100;
  return `That's ${pct < 1 ? pct.toFixed(1) : Math.round(pct)}% of ${meaning.trim()}.`;
}

// ---------------------------------------------------------------------------
// Monthly statement
// ---------------------------------------------------------------------------

export type StatementMonth = {
  /** e.g. "2026-12" */
  key: string;
  label: string;
  start: number;
  end: number;
  trades: number;
  wins: number;
  costs: number;
  net: number;
};

/** One line per month, newest first, worked back from today's balance. Pure. */
export function monthlyStatements(
  balance: number,
  closed: { closedAt: number; pnl: number; fees: number; swap?: number }[],
): StatementMonth[] {
  const byMonth = new Map<string, typeof closed>();
  for (const t of closed) {
    const d = new Date(t.closedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    byMonth.set(key, [...(byMonth.get(key) ?? []), t]);
  }
  const keys = [...byMonth.keys()].sort().reverse();
  let end = balance;
  return keys.map((key) => {
    const list = byMonth.get(key)!;
    const net = list.reduce((s, t) => s + t.pnl, 0);
    const [y, m] = key.split("-").map(Number);
    const row: StatementMonth = {
      key,
      label: new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      start: end - net,
      end,
      trades: list.length,
      wins: list.filter((t) => t.pnl > 0).length,
      costs: list.reduce((s, t) => s + t.fees - Math.min(0, t.swap ?? 0), 0),
      net,
    };
    end -= net;
    return row;
  });
}

// ---------------------------------------------------------------------------
// The Apex screen (opened from Settings and the menus)
// ---------------------------------------------------------------------------

let dialogOpen = false;
const dialogListeners = new Set<() => void>();
const ping = () => dialogListeners.forEach((l) => l());

export function openApex() {
  dialogOpen = true;
  ping();
}

export function closeApex() {
  dialogOpen = false;
  ping();
}

export function useApexOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      dialogListeners.add(l);
      return () => dialogListeners.delete(l);
    },
    () => dialogOpen,
    () => false,
  );
}
