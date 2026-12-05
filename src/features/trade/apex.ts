"use client";
/**
 * Apex: the level that should feel completely real.
 *
 * Every rule here copies something real money does to people, and stops the
 * habit that real money punishes. The "why" of each rule is shown to the
 * trader in plain words (the Apex screen and Settings), so nothing feels
 * random.
 *
 *   Getting in        earned: 30 days in a row in Wild without going below
 *                     the line (10% under its start), ending at least 5% up,
 *                     and a short check that you understand. The target and
 *                     the line never move (see wildRound).
 *                     You graduate: the Wild money moves in, nothing more.
 *   From the start    locked for good. No reset, top-up, delete or way out.
 *                     Money comes in only from a monthly deposit set once.
 *   While trading     type the dollars you could lose, 2% max per trade, 5% a
 *                     day max, 15 minutes off after a loss, market orders take
 *                     a moment to fill, news costs more, a wider stop shows
 *                     its cost first (never past 2%).
 *   Blown (30% down)  on your record, streak gone, back to Wild, Apex closed
 *                     for 30 days.
 *
 * Pure rules and numbers live here (tested); the engine enforces them.
 */
import { useSyncExternalStore } from "react";

const DAY = 86_400_000;

/** Days your Wild account must have been alive (not blown) to open Apex. */
export const APEX_WILD_DAYS = 30;
/**
 * Different days you must trade on within the round, like prop firms'
 * "minimum trading days": one lucky trade and 30 days of waiting doesn't count.
 */
export const APEX_MIN_TRADING_DAYS = 10;
/** Wild must end the 30 days at least this % above its start. */
export const APEX_TARGET_PERCENT = 5;
/** The line: going this % below Wild's start stops the 30-day count. */
export const APEX_LINE_PERCENT = 10;
/** A heads-up when Wild gets this % below its start (before the line). */
export const APEX_LINE_WARN_PERCENT = 7;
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

/** Monthly deposits you can set once when you open Apex (0 = none). */
export const APEX_MONTHLY_OPTIONS = [0, 5, 10, 25, 50, 100, 250] as const;

/** The rules, each with the real-money habit it trains. Shown to the trader. */
export const APEX_RULES = [
  {
    title: "You earn your way in",
    text: `In Wild: ${APEX_WILD_DAYS} days in a row without falling ${APEX_LINE_PERCENT}% below your start (the line), trading on at least ${APEX_MIN_TRADING_DAYS} different days, ending at least ${APEX_TARGET_PERCENT}% up (the target). Fall below the line and the count starts again once you're back above it. Then you graduate: its money moves into Apex. Exactly what you grew, no more, no less.`,
    why: "People take crazy risks with money they didn't earn (the \"house money effect\"). That's why free paper money feels fake. Every dollar in Apex is one you earned.",
  },
  {
    title: "Locked from the first second",
    text: "No reset, no top-up, no delete, no way out. Ever. Opening Apex is the lock, just like Wild.",
    why: "A real account can't be reset. Knowing there's no second chance changes every click.",
  },
  {
    title: "New money only from your monthly deposit",
    text: "When you open Apex you can set a monthly deposit, like 100 cedis a month, or none. It arrives on its own every month. You can never change it, especially not after a loss.",
    why: 'Real accounts grow from savings too. But topping up after a loss to "fix" it is how people lose far more than they planned.',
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
    title: "Moving a stop further shows you the cost",
    text: `Like a real broker, you can move a stop further away, but first Jaguar shows the extra dollars you could lose and asks you to confirm. It can never go past ${APEX_MAX_RISK_PERCENT}% of your balance, and every move is noted in your journal. Want a hard lock instead? Turn on "stops only get tighter" on this screen.`,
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
    text: `Lose 30% of what you put in and the account is blown: on your record, your streak starts again, you start a new Wild account and climb again, and Apex stays closed for ${APEX_COOLDOWN_DAYS} days.`,
    why: "Real traders who lose 30% rarely recover. Apex ends where real accounts usually do.",
  },
] as const;

/** The short check before Apex opens: you must get every one right. */
export const APEX_QUIZ = [
  {
    q: "Your Wild account started at $1,000 and fell to $850. What happens on the way to Apex?",
    options: [
      "My target drops to match",
      "My 30-day count pauses; it starts again once I'm back above $900, and the target stays $1,050",
      "Nothing changes",
    ],
    answer: 1,
  },
  {
    q: "You lose 30% of your Apex money. What happens?",
    options: [
      "I reset it and try again",
      "It's blown: on my record, I climb again from Wild, Apex closed for 30 days",
      "Nothing, it's paper money",
    ],
    answer: 1,
  },
  {
    q: "Your balance is $500. What's the most one trade can risk?",
    options: ["$10", "$100", "As much as I want"],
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
    options: [
      "Yes, and nothing is recorded",
      `Yes, after Jaguar shows the extra risk, never past ${APEX_MAX_RISK_PERCENT}%, and it's noted in my journal`,
      "Yes, or remove it",
    ],
    answer: 1,
  },
] as const;

// ---------------------------------------------------------------------------
// Getting in
// ---------------------------------------------------------------------------

export type ApexAccess =
  { ok: true; amount: number } | { ok: false; reason: string; daysLeft?: number };

export type WildRound = {
  /** Days counted so far in this run (0 while below the line). */
  days: number;
  daysLeft: number;
  /** Where Wild must end (start + 5%) and must never fall below (start - 10%). */
  target: number;
  line: number;
  /** Heads-up level (start - 7%). */
  warnAt: number;
  /** Growth so far, % of the start (can be negative). */
  pct: number;
  belowLine: boolean;
  nearLine: boolean;
  timeDone: boolean;
  targetHit: boolean;
  /** Different days you traded on in this run (when trade times are given). */
  tradingDays: number;
  tradingDaysDone: boolean;
};

/**
 * Where a Wild account stands on its way to Apex. Pure (tested).
 * The target and the line always come from what Wild started with, so
 * nobody graduates below what they put in. `cleanSince` is when the account
 * last climbed back above the line (the count starts again then).
 */
export function wildRound(o: {
  since: number;
  cleanSince?: number;
  belowLineAt?: number;
  start: number;
  balance: number;
  now: number;
  /** When your Wild trades opened (ms). Left out: the trading-days rule isn't checked. */
  tradeTimes?: number[];
}): WildRound {
  const target = o.start * (1 + APEX_TARGET_PERCENT / 100);
  const line = o.start * (1 - APEX_LINE_PERCENT / 100);
  const warnAt = o.start * (1 - APEX_LINE_WARN_PERCENT / 100);
  const belowLine = o.balance < line - 0.005 || !!o.belowLineAt;
  const from = Math.max(o.since, o.cleanSince ?? 0);
  const days = belowLine ? 0 : Math.max(0, Math.floor((o.now - from) / DAY));
  const tradingDays = new Set(
    (o.tradeTimes ?? []).filter((t) => t >= from).map((t) => new Date(t).toDateString()),
  ).size;
  return {
    days,
    daysLeft: Math.max(0, APEX_WILD_DAYS - days),
    target,
    line,
    warnAt,
    pct: o.start > 0 ? ((o.balance - o.start) / o.start) * 100 : 0,
    belowLine,
    nearLine: !belowLine && o.balance < warnAt,
    timeDone: days >= APEX_WILD_DAYS,
    targetHit: o.balance >= target - 0.005,
    tradingDays: belowLine ? 0 : tradingDays,
    tradingDaysDone: !o.tradeTimes || (!belowLine && tradingDays >= APEX_MIN_TRADING_DAYS),
  };
}

const usd = (n: number) => `$${n.toFixed(2)}`;

/**
 * Can you graduate to Apex now? Pure: pass in your Wild account (if any), its
 * start and balance, its open trades and orders, when your last Apex account
 * was blown (if ever), and whether you already have one in play.
 * The answer's `amount` is what Apex starts with: your Wild balance.
 */
export function apexAccess(opts: {
  wild?: { since: number; blownAt?: number; cleanSince?: number; belowLineAt?: number };
  wildStart: number;
  wildBalance: number;
  /** Open positions + pending orders on the Wild account. */
  wildOpen: number;
  /** When your Wild trades opened (ms), for the trading-days rule. */
  wildTradeTimes?: number[];
  lastApexBlownAt?: number;
  hasLiveApex: boolean;
  now: number;
}): ApexAccess {
  const { wild, wildStart, wildBalance, wildOpen, lastApexBlownAt, hasLiveApex, now } = opts;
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
  const r = wildRound({
    ...wild,
    start: wildStart,
    balance: wildBalance,
    now,
    tradeTimes: opts.wildTradeTimes,
  });
  if (r.belowLine)
    return {
      ok: false,
      reason: `You're below your line (${usd(r.line)}), so your 30-day count is paused. Get back above ${usd(r.line)} to start it again. Your target stays ${usd(r.target)}.`,
      daysLeft: APEX_WILD_DAYS,
    };
  if (!r.timeDone)
    return {
      ok: false,
      reason: `Day ${r.days} of ${APEX_WILD_DAYS}: ${r.daysLeft} more day${r.daysLeft === 1 ? "" : "s"} above your line (${usd(r.line)}), then end at ${usd(r.target)} or more.`,
      daysLeft: r.daysLeft,
    };
  if (!r.tradingDaysDone) {
    const more = APEX_MIN_TRADING_DAYS - r.tradingDays;
    return {
      ok: false,
      reason: `Your ${APEX_WILD_DAYS} days are done, but you traded on ${r.tradingDays} different day${r.tradingDays === 1 ? "" : "s"}. Apex needs ${APEX_MIN_TRADING_DAYS}: trade on ${more} more day${more === 1 ? "" : "s"}, so your result shows steady trading and not one lucky trade.`,
    };
  }
  if (!r.targetHit)
    return {
      ok: false,
      reason: `Your ${APEX_WILD_DAYS} days are done. You're at ${r.pct >= 0 ? "+" : ""}${r.pct.toFixed(1)}%; Apex opens at +${APEX_TARGET_PERCENT}% (${usd(r.target)}). Keep trading in Wild, no rush: steady wins this.`,
    };
  if (wildOpen > 0)
    return {
      ok: false,
      reason: "Close your open trades and orders in Wild first: its money moves into Apex.",
    };
  return { ok: true, amount: wildBalance };
}

/**
 * How many monthly deposits are due by `now`: one on each monthly
 * anniversary of `since` (opened 4 Dec: 4 Jan, 4 Feb, ...). Pure.
 */
export function depositsDue(since: number, now: number): number {
  let n = 0;
  for (;;) {
    const d = new Date(since);
    d.setMonth(d.getMonth() + n + 1);
    if (d.getTime() > now || n > 1200) return n;
    n++;
  }
}

/** When deposit number n (1, 2, ...) arrives. */
export function depositTime(since: number, n: number): number {
  const d = new Date(since);
  d.setMonth(d.getMonth() + n);
  return d.getTime();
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
  /** Money that came in from your monthly deposit. */
  deposits: number;
  net: number;
};

/** One line per month, newest first, worked back from today's balance. Pure. */
export function monthlyStatements(
  balance: number,
  closed: { closedAt: number; pnl: number; fees: number; swap?: number }[],
  deposits: { at: number; amount: number }[] = [],
): StatementMonth[] {
  const monthKey = (ms: number) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const byMonth = new Map<string, typeof closed>();
  const depositsBy = new Map<string, number>();
  for (const t of closed)
    byMonth.set(monthKey(t.closedAt), [...(byMonth.get(monthKey(t.closedAt)) ?? []), t]);
  for (const d of deposits) {
    depositsBy.set(monthKey(d.at), (depositsBy.get(monthKey(d.at)) ?? 0) + d.amount);
    if (!byMonth.has(monthKey(d.at))) byMonth.set(monthKey(d.at), []);
  }
  const keys = [...byMonth.keys()].sort().reverse();
  let end = balance;
  return keys.map((key) => {
    const list = byMonth.get(key)!;
    const net = list.reduce((s, t) => s + t.pnl, 0);
    const deposited = depositsBy.get(key) ?? 0;
    const [y, m] = key.split("-").map(Number);
    const row: StatementMonth = {
      key,
      label: new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      start: end - net - deposited,
      end,
      trades: list.length,
      wins: list.filter((t) => t.pnl > 0).length,
      costs: list.reduce((s, t) => s + t.fees - Math.min(0, t.swap ?? 0), 0),
      deposits: deposited,
      net,
    };
    end -= net + deposited;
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
