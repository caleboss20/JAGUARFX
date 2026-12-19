/**
 * The paper-trading engine: a $10,000 virtual account that fills orders at
 * live prices, watches stops and targets, and keeps a trade history.
 *
 * Runs entirely in the browser for now (no accounts or database yet), saved
 * in localStorage so a refresh keeps your positions. When auth + a database
 * arrive, this module's actions become server calls and nothing in the UI
 * needs to change: components only use the hooks and actions exported here.
 *
 *   placeOrder()  ─▶  market: opens a position now
 *                     limit/stop: waits in `pending` until the price gets there
 *   onPrice()     ─▶  fills pending orders, closes positions at SL / TP
 *   closePosition / closeAll / cancelOrder / resetAccount
 *
 * Simplifications (paper v1, documented on purpose):
 *   - Targets fill exactly at their level. Stops fill at their level, or at the
 *     next price if price jumped past it between two updates (slippage).
 *   - Background checks use the last traded price from the live ticker.
 *   - Costs like a broker Standard account: no commission, a spread around the
 *     market price (buy at the ask, sell / close at the bid; see paper-account.ts).
 *     Stops, targets and pending orders trigger on the correct side of the spread.
 *   - No leverage: positions can't be bigger than the balance.
 */
import { targetMovedFurther, type TargetMove } from "./target-moves";
import { bankPart, type BankedPart } from "./take-part";
import { catchParts } from "./catch-up";
import { asList, asRecord } from "@/lib/stored";
import { newsLockEvent, newsLockMessage, readNewsLock } from "@/features/news/news-lock";
import { missedEvents, type MidCandle } from "./catch-up";
import { dayGuardFor, type DayGuard } from "./fill-hold";
import { watchAccount, watchFrom } from "./server-watch";
import { partHit } from "./split-targets";
import { useSyncExternalStore } from "react";
import { getLiveTick, sourceOf } from "@/features/market/live-store";
import { clearGap, gapFrom, sourceSlowNow, sourceSlowSince } from "@/features/market/feed-health";
import {
  canPriceInUsd,
  helperOf,
  isForex,
  lotUnitsOf,
  sizeStep,
  marketInfo,
  valueUsd,
  withRates,
} from "@/features/market/symbols";
import { ratesAt, type CandlesBySymbol } from "./cross-rates";
import { resetStreak } from "@/features/dashboard/streak";
import { addWildRecord, BLOWN_SHARE, getWildRecord } from "./wild";
import {
  APEX_MAX_RISK_PERCENT,
  APEX_LINE_PERCENT,
  APEX_LINE_WARN_PERCENT,
  APEX_TARGET_PERCENT,
  apexAccess,
  apexOrderBlock,
  APEX_BLOWN_SHARE,
  APEX_FILL_DELAY_MS,
  depositsDue,
  depositTime,
  lossInLife,
  stopMoveAllowed,
  type ApexAccess,
} from "./apex";
import { getCalendarEvents } from "@/features/news/use-news";
import { spreadWidening } from "./news-spread";
import { bigEventsSoon, currenciesFor } from "@/features/news/calendar";
import {
  exitFill,
  FEE_RATE_PER_SIDE,
  pendingFill,
  positionPnl,
  riskAtStopUsd,
  STOP_OUT_LEVEL,
  type Side,
} from "./order-math";
import {
  brokerQuote,
  DEFAULT_GUARDRAILS,
  exitPrice,
  maxDailyLoss,
  PAPER_ACCOUNT,
  rolloversBetween,
  swapPerNight,
} from "./paper-account";
import { captureEntry, captureExit } from "@/features/journal/journal-store";
import { formatDuration } from "@/features/journal/trade-story";
import {
  clearTicks,
  getActivePlan,
  getPlanState,
  planSnapshot,
  usePlans,
  type PlanSnapshot,
} from "@/features/plan/plan-store";
import type { RiskControls } from "@/features/plan/plan-rules";
import {
  checkChallenge,
  feeText,
  rewardStatus,
  type Reward,
  inNewsWindow,
  money,
  presetById,
  rollDay,
  type ChallengePreset,
  commissionPerSide,
  firmDay,
  resetText,
} from "@/features/challenge/rules";
import {
  latchSafety,
  safetyHoldsFill,
  safetyLockText,
  safetyProblem,
  safetyStatus,
  type SafetyStop,
} from "@/features/challenge/safety-stop";
import { takeLive } from "@/features/cloud/live-keys";

/**
 * How a trade opened: at the market price, or when price reached a waiting limit or
 * stop order. Recorded from 19 Dec 2026 (the founder: mentors teach order types);
 * older trades leave it out and say "Not recorded".
 */
export type EntryType = "market" | "limit" | "stop";

export type Position = {
  id: string;
  symbol: string;
  side: Side;
  size: number;
  entry: number;
  /** Market, limit or stop. Set where it opens: here, and in server-watch.ts. */
  entryType?: EntryType;
  stopLoss: number;
  /** The stop when the trade opened (the stop may be moved later). Sets what 1R is. */
  initialStopLoss?: number;
  /** Each time the stop was moved further away: when, from, to, and the extra dollars at risk. */
  stopMoves?: StopMove[];
  /** The stop before you pressed Breakeven, so "Undo breakeven" can put it back. */
  stopBeforeBreakeven?: number;
  takeProfit?: number;
  /** The target when the trade opened (older trades don't have it). */
  initialTakeProfit?: number;
  /** Each time the target was moved further away or removed (target-moves.ts). */
  targetMoves?: TargetMove[];
  /** The account balance when it opened, so its risk % stays as it was. */
  balanceAtOpen?: number;
  /** e.g. 10 for 10:1 (older saved trades without it count as 1:1). */
  leverage?: number;
  openedAt: number;
  /** Overnight swap charged so far (negative = cost); settled into the balance on close. */
  swap?: number;
  /** Rollovers already charged (so each night is charged once). */
  swapNights?: number;
  /** When the stop / target were last moved (catch-up only checks prices after it). */
  levelsAt?: number;
  /** Split take-profit: the size it opened with, its parts, and what each part did. */
  startSize?: number;
  parts?: {
    price: number;
    share: number;
    done?: { at: number; price: number; size: number; pnl: number; fee: number };
    /** Closed by hand (25% / 50%...), not by reaching a take-profit level. */
    manual?: boolean;
  }[];
  /** Move the stop to entry once the first part has closed. */
  beAfterFirst?: boolean;
  /** "I'm wrong if...": what would prove this trade wrong, written before entering. */
  wrongIf?: string;
  /** Made for a mentor's assignment: what their class is told about it. */
  forClass?: ClassTag;
};

/** Fixed when the order is placed (features/classes). The trade carries it to its end. */
export type ClassTag = {
  classId: string;
  taskId: string;
  /** One of the class's strategies, or none. */
  strategy: string | null;
  /** The student's answers, in the order of the assignment's questions. */
  replies: string[];
};

export type PendingOrder = {
  id: string;
  symbol: string;
  side: Side;
  type: "limit" | "stop";
  price: number;
  size: number;
  stopLoss: number;
  takeProfit?: number;
  leverage?: number;
  createdAt: number;
  /** The plan checklist when the order was placed (recorded in the journal on fill). */
  plan?: PlanSnapshot;
  /** Split take-profit, carried to the position when the order fills. */
  parts?: { price: number; share: number }[];
  beAfterFirst?: boolean;
  wrongIf?: string;
  forClass?: ClassTag;
};

/** "rule-break": a prop-firm challenge broke a loss limit and the firm closed everything. */
export type CloseReason = "take-profit" | "stop-loss" | "manual" | "stop-out" | "rule-break";

export type ClosedTrade = Omit<Position, "id"> & {
  id: string;
  exit: number;
  closedAt: number;
  reason: CloseReason;
  /** Net result after entry + exit fees and swap. */
  pnl: number;
  fees: number;
  /** Imported trades: 1R in dollars, from the broker's own money (right for any market). */
  riskUsd?: number;
  /** Set when the trade came from another platform's history (see features/import). */
  imported?: { from: string; rawSymbol: string; lots?: number };
  /** Checked once for a stop or target that closed late (see repairLateExits). */
  lateChecked?: boolean;
  /** Closed by Jaguar's server while no Jaguar tab was open (see /api/watch). */
  closedWhileAway?: boolean;
  /** You've been told about it. */
  awaySeen?: boolean;
};

export type PaperState = {
  /** What the account started with (sets the daily loss limit). */
  startingBalance: number;
  balance: number;
  positions: Position[];
  pending: PendingOrder[];
  closed: ClosedTrade[];
  /**
   * A prop-firm challenge account: a copy of its challenge info (the account
   * list holds the real one). It travels with the account's data so the
   * server's minute watcher can apply the firm's rules while the app is closed;
   * a failure it finds comes back to the account list when the app loads.
   */
  challenge?: ChallengeInfo;
  /**
   * Today's locking guardrails and the bounds of your day, so the server's
   * minute watcher holds waiting orders as the app does (fill-hold.ts).
   * Written on every save; absent when nothing locks.
   */
  dayGuard?: DayGuard;
};

/** Something worth telling the trader about (shown as a toast). */
/** What happened, for alerts (sounds / desktop notifications). */
export type AlertKind = "filled" | "entry" | "tp" | "sl" | "closed" | "placed" | "swap" | "info";

export type EngineEvent = {
  id: string;
  /** Optional follow-up link shown on the toast, e.g. "Review in journal". */
  link?: { href: string; label: string };
  tone: "profit" | "loss" | "neutral";
  title: string;
  detail: string;
  /** Event type for alerts; plain info messages have none. */
  kind?: AlertKind;
  /** Set when a trade closed: the "How do you feel?" pop-up uses it. */
  tradeId?: string;
};

const STORAGE_KEY = "jaguar-paper-v1";
const ACCOUNTS_KEY = "jaguar-paper-accounts";
/** Where an account's state lives ("main" keeps the original key). */
export const keyFor = (id: string) => (id === "main" ? STORAGE_KEY : `${STORAGE_KEY}:${id}`);
const INITIAL: PaperState = {
  startingBalance: PAPER_ACCOUNT.startingBalance,
  balance: PAPER_ACCOUNT.startingBalance,
  positions: [],
  pending: [],
  closed: [],
};

/** Why an order on a cross pair can't be placed right now (its helper rate isn't known yet). */
const CROSS_RATE_TEXT = (symbol: string) => {
  const name = marketInfo(symbol)?.displayName ?? symbol;
  const via = marketInfo(helperOf(symbol) ?? "")?.displayName ?? "the helper rate";
  return `${name} is priced in another currency, and Jaguar needs ${via} to turn it into dollars. That price hasn't arrived yet: try again in a moment.`;
};

/** A number, or 0 for an amount that can't be worked out yet (see positionMargin). */
const finite = (n: number) => (Number.isFinite(n) ? n : 0);

// ---------------------------------------------------------------------------
// Store plumbing (same pattern as live-store.ts)
// ---------------------------------------------------------------------------

let state: PaperState | null = null; // loaded lazily, in the browser only
const listeners = new Set<() => void>();
const eventListeners = new Set<(e: EngineEvent) => void>();

/** A saved account, with anything damaged put back to empty rather than breaking the page. */
function readState(raw: string): PaperState {
  const saved = asRecord<PaperState>(JSON.parse(raw));
  if (!saved) return INITIAL;
  const money = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? v : or);
  return {
    ...INITIAL,
    ...saved,
    startingBalance: money(saved.startingBalance, INITIAL.startingBalance),
    balance: money(saved.balance, money(saved.startingBalance, INITIAL.balance)),
    positions: asList(saved.positions),
    pending: asList(saved.pending),
    closed: asList(saved.closed),
  };
}

function load(): PaperState {
  if (state) return state;
  try {
    const raw = localStorage.getItem(keyFor(loadAccounts().active));
    state = raw ? readState(raw) : INITIAL;
  } catch {
    state = INITIAL;
  }
  return state;
}

/**
 * Another device changed a trading account (a take profit moved, a trade
 * opened) and cloud sync wrote it into this browser: forget the copies held
 * in memory and re-read, so every screen shows it now, without a reload.
 */
function rereadFromStorage() {
  accounts = null;
  state = null;
  accountListeners.forEach((l) => l());
  listeners.forEach((l) => l());
}
// (Only registers: nothing runs until cloud sync, in the browser, takes an item.)
takeLive((key) => key === ACCOUNTS_KEY || key.startsWith(STORAGE_KEY), rereadFromStorage);

function commit(next: PaperState) {
  next = withDayGuard(next);
  const prev = state;
  state = next;
  try {
    localStorage.setItem(keyFor(loadAccounts().active), JSON.stringify(next));
  } catch {
    // Storage blocked: the account still works until the tab closes.
  }
  listeners.forEach((l) => l());
  checkBlown(next);
  trackWildLine(prev, next);
  noticeProfitTarget(prev, next);
  trackChallenge(next);
}

/**
 * Saves today's locking limits into the account for the server (fill-hold.ts).
 * Challenges follow the firm's rules, which the server applies itself.
 */
function withDayGuard(s: PaperState): PaperState {
  const guard = activeAccountInfo()?.challenge
    ? undefined
    : dayGuardFor(dailyLimits(s.startingBalance), Date.now());
  if (JSON.stringify(guard) === JSON.stringify(s.dayGuard)) return s;
  const next = { ...s, dayGuard: guard };
  if (!guard) delete next.dayGuard; // nothing locks: don't save an empty field
  return next;
}

/** Tell you once, the moment today's closed profit reaches your plan's target. */
function noticeProfitTarget(prev: PaperState | null, s: PaperState) {
  if (!prev || prev.closed.length === s.closed.length) return;
  if (activeAccountInfo()?.challenge) return; // challenges follow the firm's rules only
  const { profitTarget, profitLocks } = dailyLimits(s.startingBalance);
  if (!Number.isFinite(profitTarget)) return;
  const before = todayStats(prev).realizedPnl;
  const now = todayStats(s).realizedPnl;
  if (before >= profitTarget || now < profitTarget) return;
  emit({
    tone: "profit",
    title: `Daily profit target reached: +$${now.toFixed(2)}`,
    detail: profitLocks
      ? "You chose to stop here and keep it. Trading resumes tomorrow."
      : "Your plan says this is a good place to stop and keep it. The choice is yours.",
  });
}

/**
 * Wild's road to Apex (apex.ts wildRound): the target and the line come from
 * what Wild started with and never move. Falling below the line pauses the
 * 30-day count; climbing back above it starts the count again from day 1.
 * A heads-up comes first, when the balance nears the line.
 */
function trackWildLine(prev: PaperState | null, s: PaperState) {
  const info = activeAccountInfo();
  const w = info.wild;
  if (!w || w.apex || w.blownAt || w.graduatedAt) return;
  const start = s.startingBalance;
  const line = start * (1 - APEX_LINE_PERCENT / 100);
  const warnAt = start * (1 - APEX_LINE_WARN_PERCENT / 100);
  const target = start * (1 + APEX_TARGET_PERCENT / 100);
  const money = (n: number) => `$${n.toFixed(2)}`;
  const now = Date.now();
  if (s.balance < line - 0.005 && !w.belowLineAt) {
    patchAccount(info.id, (x) => ({ ...x, wild: { ...x.wild!, belowLineAt: now } }));
    emit({
      tone: "loss",
      title: `Below your line (${money(line)}): your 30-day count is paused`,
      detail: `Get back above ${money(line)} and the count starts again from day 1. Your target stays ${money(target)}: it never moves. Smaller trades are the way back.`,
      link: { href: "/dashboard", label: "See where you stand" },
    });
    return;
  }
  if (s.balance >= line - 0.005 && w.belowLineAt) {
    patchAccount(info.id, (x) => ({
      ...x,
      wild: { ...x.wild!, belowLineAt: undefined, cleanSince: now },
    }));
    emit({
      tone: "neutral",
      title: "Back above your line: day 1 starts today",
      detail: `Stay above ${money(line)} for 30 days in a row, trade on 10 different days, and end at ${money(target)} or more to earn Apex.`,
    });
    return;
  }
  const wasAbove = !prev || prev.balance >= warnAt;
  if (s.balance < warnAt && s.balance >= line && wasAbove && !w.lineWarnedAt) {
    patchAccount(info.id, (x) => ({ ...x, wild: { ...x.wild!, lineWarnedAt: now } }));
    emit({
      tone: "neutral",
      title: `You're ${money(s.balance - line)} from your line`,
      detail: `Below ${money(line)}, your 30-day count to Apex pauses. Take smaller trades or a short break.`,
    });
  } else if (s.balance >= start && w.lineWarnedAt) {
    patchAccount(info.id, (x) => ({ ...x, wild: { ...x.wild!, lineWarnedAt: undefined } }));
  }
}

/**
 * Wild mode: an account with nothing open and 10% or less of its start left
 * is blown. It goes on your record and your streak starts again.
 */
function checkBlown(s: PaperState) {
  const a = loadAccounts();
  const info = a.list.find((x) => x.id === a.active);
  if (!info?.wild || info.wild.blownAt || info.wild.graduatedAt) return;
  const apex = !!info.wild.apex;
  const share = apex ? APEX_BLOWN_SHARE : BLOWN_SHARE;
  if (s.positions.length || s.balance > s.startingBalance * share) return;
  const now = Date.now();
  commitAccounts({
    ...a,
    list: a.list.map((x) =>
      x.id === info.id ? { ...x, wild: { ...info.wild!, blownAt: now } } : x,
    ),
  });
  addWildRecord({
    name: info.name,
    startingBalance: s.startingBalance,
    since: info.wild.since,
    endedAt: now,
    how: "blown",
    finalBalance: s.balance,
    locked: !!info.wild.lockedAt,
    ...(apex ? { level: "apex" as const } : {}),
  });
  resetStreak(now);
  if (apex) {
    emit({
      tone: "loss",
      title: `${info.name} is blown`,
      detail:
        "You lost 30% of what you put in. It's on your record for good, your streak starts again, and Apex opens again in 30 days. Start a new Wild account and climb again.",
    });
    const wild = a.list.find(isLiveWild);
    if (wild) setTimeout(() => switchAccount(wild.id), 0);
    return;
  }
  emit({
    tone: "loss",
    title: `${info.name} is blown`,
    detail: info.wild.lockedAt
      ? "It's locked, so it stays exactly like this, on your record for good. Your streak starts again. Start a new Wild account when you're ready."
      : "It's on your record, and your streak starts again. Reset it when you're ready to try again.",
  });
}

/** The account that is trading now, with its Wild mode flags. */
/**
 * What one side of a trade (opening or closing) costs in commission. Jaguar's
 * own accounts have none (FEE_RATE_PER_SIDE is 0, you pay the spread). A
 * prop-firm challenge charges the firm's commission per lot, half on each side.
 */
export function sideFee(symbol: string, size: number, price: number): number {
  const c = activeAccountInfo()?.challenge;
  if (c)
    return commissionPerSide(
      presetById(c.preset),
      symbol,
      size / lotUnitsOf(symbol),
      valueUsd(symbol, size, price),
    );
  return valueUsd(symbol, size, price) * FEE_RATE_PER_SIDE;
}

export function activeAccountInfo(): PaperAccountInfo {
  const a = loadAccounts();
  return a.list.find((x) => x.id === a.active) ?? a.list[0];
}

function patchAccount(id: string, patch: (x: PaperAccountInfo) => PaperAccountInfo) {
  const a = loadAccounts();
  commitAccounts({ ...a, list: a.list.map((x) => (x.id === id ? patch(x) : x)) });
}

/** Apex: the trader's choice for "stops only get tighter" (on = lock, off = warn). */
export function setApexStopRule(id: string, tighterOnly: boolean) {
  patchAccount(id, (x) =>
    x.wild?.apex ? { ...x, wild: { ...x.wild, looseStops: !tighterOnly } } : x,
  );
}

// ---------------------------------------------------------------------------
// Several paper accounts (like TradingView's paper trading accounts).
// Only the ACTIVE account trades live; the others keep their positions as
// they are until you switch back.
// ---------------------------------------------------------------------------

/** A stop moved further from safety (journal, Mirror, mistakes ledger). */
export type StopMove = { at: number; from: number; to: number; extra: number };

/** A stop move waiting for "Yes, move it" (Apex shows the extra risk first). */
export type WidenRequest = {
  id: string;
  symbol: string;
  patch: { stopLoss?: number; takeProfit?: number; stopBeforeBreakeven?: number };
  price: number;
  lossBefore: number;
  lossAfter: number;
  balance: number;
  /** Your plan's risk per trade (%, $), and whether this move goes past it (warn mode). */
  limit?: { pct: number; usd: number; over: boolean; fromPlan: boolean };
};
let widenAsker: ((r: WidenRequest) => void) | null = null;
/** The confirm dialog registers itself here (widen-stop-confirm.tsx). */
export function setWidenAsker(f: ((r: WidenRequest) => void) | null) {
  widenAsker = f;
}

/** Wild mode flags (see wild.ts). */
export type WildInfo = {
  /** When the account became a Wild account (ms). */
  since: number;
  /** Locked for good (from the first second): no reset, no top-up, no delete, no switching off. */
  lockedAt?: number;
  /** Lost 90% of its start (Apex: 30%): blown, on your record. */
  blownAt?: number;
  /** An Apex account (see apex.ts): locked from the start, with stricter rules. */
  apex?: boolean;
  /** Apex: what this money would be in your life, e.g. "my rent for a year". */
  meaning?: string;
  /** Wild: last time the balance climbed back above the line (the 30-day count restarted). */
  cleanSince?: number;
  /** Wild: below the line (10% under its start) since then; the 30-day count is paused. */
  belowLineAt?: number;
  /** Wild: already warned about getting close to the line (cleared once well above it). */
  lineWarnedAt?: number;
  /** Wild: graduated to Apex (its money moved there). A win on your record. */
  graduatedAt?: number;
  /** Apex: the monthly deposit, set once when it opened (never changes). */
  monthly?: number;
  /** Apex: monthly deposits already paid in, and when. */
  depositsPaid?: number;
  deposits?: { at: number; amount: number }[];
  /** Wild: where the money would come from, and how long it took to save. */
  source?: string;
  saveMonths?: number;
  /** Apex: "stops only get tighter" switched off by the trader (Jaguar warns instead). */
  looseStops?: boolean;
};
/**
 * A prop-firm challenge account (see features/challenge/rules.ts). Each try
 * and each phase is its own account, like at the firm; a failed one stays
 * read-only.
 */
export type ChallengeInfo = {
  /** Preset id, e.g. "ee-2-legacy". */
  preset: string;
  /** 1 or 2 = evaluation phase, 0 = funded. */
  phase: number;
  /** Which try this is for this preset and size (1, 2, 3...). */
  tryNo: number;
  since: number;
  /** The firm's day (22:00 London) and the higher of balance or equity when it began. */
  dayKey?: string;
  dayBase?: number;
  /** Highest balance or equity reached (trailing max loss). */
  high?: number;
  /** Last moment the rules were checked live (catch-up replays from here). */
  checkedAt?: number;
  failedAt?: number;
  failRule?: "daily" | "max";
  failFloor?: number;
  failEquity?: number;
  passedAt?: number;
  /** Rewards taken on the funded account (balance goes back to the start each time). */
  rewards?: Reward[];
  /** The account for the next phase, once opened; and the one before. */
  nextId?: string;
  prevId?: string;
  /** Your own safety stop, tighter than the firm's limits (safety-stop.ts). Optional. */
  safety?: SafetyStop;
};
export type PaperAccountInfo = {
  id: string;
  name: string;
  wild?: WildInfo;
  challenge?: ChallengeInfo;
  /** The account a student trades a mentor's class with: `id` is the class. */
  mentorClass?: { id: string };
  /** A history-only account: your real trades imported from another platform. */
  imported?: {
    source: string;
    at: number;
    currency?: string;
    /** Deposits (+) and withdrawals (-) after the start: they move the balance, not the profit. */
    cashFlows?: { at: number; amount: number }[];
  };
};
export type AccountsState = { active: string; list: PaperAccountInfo[] };
const DEFAULT_ACCOUNTS: AccountsState = { active: "main", list: [{ id: "main", name: "Main" }] };

let accounts: AccountsState | null = null;
const accountListeners = new Set<() => void>();

function loadAccounts(): AccountsState {
  if (accounts) return accounts;
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? asRecord<AccountsState>(JSON.parse(raw)) : null;
    if (parsed) parsed.list = asList(parsed.list);
    accounts =
      parsed && parsed.list?.length && parsed.list.some((a) => a.id === parsed.active)
        ? {
            ...parsed,
            // Wild is locked from the first second, like a real account. Older
            // Wild accounts that were never locked are locked from when they began.
            list: parsed.list.map((a) =>
              a.wild && !a.wild.lockedAt
                ? { ...a, wild: { ...a.wild, lockedAt: a.wild.since } }
                : a,
            ),
          }
        : DEFAULT_ACCOUNTS;
  } catch {
    accounts = DEFAULT_ACCOUNTS;
  }
  return accounts;
}

function commitAccounts(next: AccountsState) {
  accounts = next;
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  } catch {}
  accountListeners.forEach((l) => l());
}

function subscribeAccounts(l: () => void) {
  accountListeners.add(l);
  return () => {
    accountListeners.delete(l);
  };
}

export function useAccounts(): AccountsState {
  return useSyncExternalStore(subscribeAccounts, loadAccounts, () => DEFAULT_ACCOUNTS);
}

/** Balance of any account without switching to it (for the account list). */
export function peekBalance(id: string): number {
  if (id === loadAccounts().active) return load().balance;
  try {
    const raw = localStorage.getItem(keyFor(id));
    return raw ? (JSON.parse(raw) as PaperState).balance : INITIAL.balance;
  } catch {
    return INITIAL.balance;
  }
}

function reloadActive() {
  state = null; // next read loads the newly active account
  listeners.forEach((l) => l());
}

/** Make another account the active one. */
export function switchAccount(id: string, opts: { quiet?: boolean } = {}) {
  const a = loadAccounts();
  if (id === a.active || !a.list.some((x) => x.id === id)) return;
  commitAccounts({ ...a, active: id });
  reloadActive();
  if (opts.quiet) return; // moving between Practice and Broker journal pages
  const name = a.list.find((x) => x.id === id)!.name;
  emit({ tone: "neutral", title: `Switched to ${name}`, detail: "This account is now trading." });
}

/** A Wild account still in play: not blown, not graduated (and not Apex). */
const isLiveWild = (x: PaperAccountInfo) =>
  !!x.wild && !x.wild.apex && !x.wild.blownAt && !x.wild.graduatedAt;
const isLiveApex = (x: PaperAccountInfo) => !!x.wild?.apex && !x.wild.blownAt;

/** Create a new account with its own balance, and switch to it. */
export function createAccount(
  name: string,
  startingBalance: number,
  wild = false,
  origin?: { source: string; saveMonths: number },
) {
  const a = loadAccounts();
  // One Wild account at a time, like one real broker account you grow: a new
  // one only once the current one is blown (or graduated to Apex).
  const live = wild && a.list.find(isLiveWild);
  if (live) {
    emit({
      tone: "loss",
      title: "You already have a Wild account",
      detail: `${live.name} is your Wild account. Grow that one: a new one opens only if it's blown.`,
    });
    return;
  }
  // Locked from the first second: no reset, no top-up, no delete, no way out.
  const now = Date.now();
  addAccount(name, startingBalance, wild ? { since: now, lockedAt: now, ...origin } : undefined);
}

function addAccount(
  name: string,
  startingBalance: number,
  flags?: WildInfo,
  challenge?: ChallengeInfo,
  mentorClass?: PaperAccountInfo["mentorClass"],
): string {
  const a = loadAccounts();
  const id = uid();
  const clean = name.trim().slice(0, challenge ? 40 : 24) || `Account ${a.list.length + 1}`;
  try {
    localStorage.setItem(
      keyFor(id),
      JSON.stringify({ ...INITIAL, startingBalance, balance: startingBalance }),
    );
  } catch {}
  commitAccounts({
    active: id,
    list: [
      ...a.list,
      {
        id,
        name: clean,
        ...(flags ? { wild: flags } : {}),
        ...(challenge ? { challenge } : {}),
        ...(mentorClass ? { mentorClass } : {}),
      },
    ],
  });
  reloadActive();
  emit({
    tone: "neutral",
    title: `${clean} created`,
    detail: `Starting balance $${startingBalance.toLocaleString("en-US", { maximumFractionDigits: 2 })}.`,
  });
  return id;
}

/**
 * Switch to the account for a mentor's class, made the first time at the balance
 * the mentor chose. Apart from the student's own accounts, so the class sees
 * only what was traded for it.
 */
export function openClassAccount(cls: { id: string; name: string; startingBalance: number }) {
  const existing = loadAccounts().list.find((x) => x.mentorClass?.id === cls.id);
  if (existing) switchAccount(existing.id);
  else addAccount(cls.name, cls.startingBalance, undefined, undefined, { id: cls.id });
}

/** Every class account with its saved state and key, for telling classes about their trades. */
export const classAccounts = (): { key: string; state: PaperState }[] =>
  loadAccounts()
    .list.filter((x) => x.mentorClass)
    .map((x) => ({ key: keyFor(x.id), state: peekAccount(x.id) }));

// ---------------------------------------------------------------------------
// Prop-firm challenges (rules in features/challenge/rules.ts)
// ---------------------------------------------------------------------------

const challengeName = (p: ChallengePreset, size: number, phase: number, tryNo: number) =>
  `${p.firmName} ${p.name} $${size >= 1000 ? `${size / 1000}K` : size} · ${phase === 0 ? "Funded" : `Phase ${phase}`} · Try ${tryNo}`;

/** Start a new try of a challenge: a fresh account at the firm's size, switched to. */
export function startChallenge(presetId: string, size: number): string | null {
  const p = presetById(presetId);
  if (!p || !p.fees[size]) return null;
  // FTMO Instant has no challenge: it starts funded (phase 0).
  const first = p.steps === 0 ? 0 : 1;
  const tries = loadAccounts().list.filter(
    (x) =>
      x.challenge?.preset === presetId &&
      x.challenge.phase === first &&
      peekAccount(x.id).startingBalance === size,
  ).length;
  const tryNo = tries + 1;
  return addAccount(challengeName(p, size, first, tryNo), size, undefined, {
    preset: presetId,
    phase: first,
    tryNo,
    since: Date.now(),
  });
}

/** After passing a phase: open the next one (Phase 2, or the funded account). */
export function openNextPhase(id: string): string | null {
  const info = loadAccounts().list.find((x) => x.id === id);
  const c = info?.challenge;
  const p = c && presetById(c.preset);
  if (!info || !c || !p || !c.passedAt) return null;
  if (c.nextId && loadAccounts().list.some((x) => x.id === c.nextId)) {
    switchAccount(c.nextId);
    return c.nextId;
  }
  const size = peekAccount(id).startingBalance;
  const phase = c.phase < p.steps ? c.phase + 1 : 0;
  const nextId = addAccount(challengeName(p, size, phase, c.tryNo), size, undefined, {
    preset: c.preset,
    phase,
    tryNo: c.tryNo,
    since: Date.now(),
    prevId: id,
  });
  patchAccount(id, (x) => ({ ...x, challenge: { ...x.challenge!, nextId } }));
  return nextId;
}

/** Closed trades that count for this funded period (after the last reward). */
const sinceReward = (s: PaperState, c: ChallengeInfo) => {
  const last = c.rewards?.at(-1)?.at;
  return last ? s.closed.filter((t) => t.closedAt > last) : s.closed;
};

/** Can the active funded account ask for a reward now? */
export function rewardNow(info: PaperAccountInfo, s: PaperState, now = Date.now()) {
  const c = info.challenge;
  const p = c && presetById(c.preset);
  if (!c || !p || c.phase !== 0 || c.failedAt) return undefined;
  return rewardStatus({
    preset: p,
    startingBalance: s.startingBalance,
    balance: s.balance,
    openTrades: s.positions.length,
    since: c.since,
    lastRewardAt: c.rewards?.at(-1)?.at,
    closed: sinceReward(s, c),
    now,
  });
}

/**
 * Take a reward on the active funded account, like at the firm: the profit
 * is split, your share is written down (practice money, nothing is paid),
 * and the balance goes back to the starting size for the next 14 days.
 */
export function requestReward(): Reward | null {
  const info = activeAccountInfo();
  const s = load();
  const r = rewardNow(info, s);
  const c = info.challenge;
  const p = c && presetById(c.preset);
  if (!r?.ready || !c || !p) return null;
  const first = !c.rewards?.length;
  const reward: Reward = {
    at: Date.now(),
    profit: r.profit,
    share: r.share,
    you: r.you,
    feeBack: first && p.feeRefunded ? feeText(p, s.startingBalance) : undefined,
  };
  patchAccount(info.id, (x) => ({
    ...x,
    challenge: {
      ...x.challenge!,
      rewards: [...(x.challenge!.rewards ?? []), reward],
      high: s.startingBalance,
      dayBase: s.startingBalance,
    },
  }));
  // Keep the account's copy in step, or the old high would come back.
  commit({ ...s, balance: s.startingBalance, challenge: activeAccountInfo().challenge });
  emit({
    tone: "profit",
    title: `Reward taken: $${r.you.toFixed(2)}`,
    detail: `${r.share}% of $${r.profit.toFixed(2)} profit${reward.feeBack ? `, plus your ${reward.feeBack} fee back` : ""}. Practice money: nothing is paid out.`,
  });
  return reward;
}

/** The active challenge's rules check right now (undefined for other accounts). */
export function challengeCheck(s: PaperState, info: PaperAccountInfo, now = Date.now()) {
  const c = info.challenge;
  const preset = c && presetById(c.preset);
  if (!c || !preset) return undefined;
  const equity = s.balance + (info.id === loadAccounts().active ? openPnlNow(s) : 0);
  const day =
    c.failedAt || c.passedAt ? c : rollDay(c, now, s.balance, equity, s.startingBalance, preset);
  return {
    preset,
    equity,
    check: checkChallenge({
      preset,
      phase: c.phase,
      startingBalance: s.startingBalance,
      balance: s.balance,
      equity,
      openTrades: s.positions.length,
      dayBase: day.dayBase ?? s.startingBalance,
      high: day.high ?? s.startingBalance,
      openTimes: [...s.positions, ...s.closed].map((t) => t.openedAt),
      closed: sinceReward(s, c),
    }),
  };
}

let checkingChallenge = false;
/**
 * Watch the active challenge on every change and price: keep the day's base
 * and the high-water mark, fail it the moment equity touches a floor (every
 * trade closed at market, like the firm), or mark the phase passed.
 */
/** Save without the commit side effects (used to keep the challenge copy in step). */
function saveQuiet(next: PaperState) {
  state = next;
  try {
    localStorage.setItem(keyFor(loadAccounts().active), JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}

/** Keep the account data's copy of the challenge equal to the account list's. */
function syncChallengeCopy() {
  const c = activeAccountInfo()?.challenge;
  const s = load();
  if (c && JSON.stringify(s.challenge) !== JSON.stringify(c)) saveQuiet({ ...s, challenge: c });
}

function trackChallenge(s: PaperState) {
  if (checkingChallenge) return;
  const info = activeAccountInfo();
  const c = info?.challenge;
  if (!c) return;
  // The server's watcher moved the day or the trailing high on while the app was closed.
  const away = s.challenge;
  if (
    away &&
    !c.failedAt &&
    ((away.dayKey ?? "") > (c.dayKey ?? "") || (away.high ?? 0) > (c.high ?? 0))
  )
    patchAccount(info.id, (x) => ({
      ...x,
      challenge: {
        ...x.challenge!,
        ...((away.dayKey ?? "") > (x.challenge!.dayKey ?? "")
          ? { dayKey: away.dayKey, dayBase: away.dayBase }
          : {}),
        high: Math.max(away.high ?? 0, x.challenge!.high ?? 0) || undefined,
        checkedAt: Math.max(away.checkedAt ?? 0, x.challenge!.checkedAt ?? 0) || undefined,
      },
    }));
  // The server's watcher found a broken limit while the app was closed.
  if (away?.failedAt && !c.failedAt) {
    patchAccount(info.id, (x) => ({
      ...x,
      challenge: {
        ...x.challenge!,
        dayKey: away.dayKey,
        dayBase: away.dayBase,
        high: away.high,
        failedAt: away.failedAt,
        failRule: away.failRule,
        failFloor: away.failFloor,
        failEquity: away.failEquity,
      },
    }));
    const preset = presetById(c.preset);
    emit({
      tone: "loss",
      title: `Challenge failed while you were away: ${away.failRule === "daily" ? "Max daily loss" : "Max loss"} broken`,
      detail: `At ${new Date(away.failedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} equity reached ${money(away.failEquity ?? 0)}, the limit was ${money(away.failFloor ?? 0)}. ${preset?.firmName ?? "The firm"} watches even when your laptop is off, so Jaguar does too.`,
      link: { href: `/challenges/${info.id}`, label: "See what happened" },
    });
    syncChallengeCopy();
    return;
  }
  if (c.failedAt || c.passedAt) {
    syncChallengeCopy();
    return;
  }
  const now = Date.now();
  const r = challengeCheck(s, info, now);
  if (!r) return;
  const day = rollDay(c, now, s.balance, r.equity, s.startingBalance, r.preset);
  const { check, preset } = r;
  if (check.broken) {
    checkingChallenge = true;
    try {
      let next: PaperState = { ...s, pending: [] };
      for (const p of s.positions) {
        const t = getLiveTick(p.symbol);
        if (t) next = closeIn(next, p.id, exitPrice(p.side, t.price, p.symbol), "rule-break", now);
      }
      commit(next);
    } finally {
      checkingChallenge = false;
    }
    patchAccount(info.id, (x) => ({
      ...x,
      challenge: {
        ...x.challenge!,
        ...day,
        failedAt: now,
        failRule: check.broken!.rule,
        failFloor: check.broken!.floor,
        failEquity: check.broken!.equity,
      },
    }));
    const time = new Date(now).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    emit({
      tone: "loss",
      title: `Challenge failed: ${check.broken.rule === "daily" ? "Max daily loss" : "Max loss"} broken at ${time}`,
      detail: `Equity reached ${money(check.broken.equity)}, the limit was ${money(check.broken.floor)}. Open trades were closed and this account is now read-only, like at ${preset.firmName}.`,
      link: { href: `/challenges/${info.id}`, label: "See what happened" },
    });
    syncChallengeCopy();
    return;
  }
  if (check.passed) {
    patchAccount(info.id, (x) => ({ ...x, challenge: { ...x.challenge!, ...day, passedAt: now } }));
    emit({
      tone: "profit",
      title: `Phase ${c.phase} passed`,
      detail:
        c.phase < preset.steps
          ? `Every goal is met. Open Phase ${c.phase + 1} when you're ready.`
          : "Every goal is met. Your funded account is ready to open.",
      link: { href: `/challenges/${info.id}`, label: "Open the next step" },
    });
    syncChallengeCopy();
    return;
  }
  noticeSafetyStop(info.id, c, preset, {
    equity: r.equity,
    startingBalance: s.startingBalance,
    dayBase: day.dayBase ?? s.startingBalance,
    high: day.high ?? s.startingBalance,
    dayKey: day.dayKey ?? firmDay(now, preset),
    firmDailyFloor: check.dailyFloor,
    firmMaxFloor: check.maxFloor,
    now,
  });
  // Checked live up to now (saved once a minute: catch-up replays from here).
  const checkedAt = now - (c.checkedAt ?? 0) > 60_000 ? now : c.checkedAt;
  if (
    day.dayKey !== c.dayKey ||
    day.dayBase !== c.dayBase ||
    day.high !== c.high ||
    checkedAt !== c.checkedAt
  )
    patchAccount(info.id, (x) => ({ ...x, challenge: { ...x.challenge!, ...day, checkedAt } }));
  syncChallengeCopy();
}

/**
 * Your own safety stop: the moment equity reaches it, record it (so it holds
 * for the rest of the firm's day, or until you change a total stop) and say
 * so once. Open trades stay open with their own stops; lock mode holds new
 * and waiting orders (challengeLock).
 */
function noticeSafetyStop(
  accountId: string,
  c: ChallengeInfo,
  preset: ChallengePreset,
  x: {
    equity: number;
    startingBalance: number;
    dayBase: number;
    high: number;
    dayKey: string;
    firmDailyFloor: number;
    firmMaxFloor: number;
    now: number;
  },
) {
  const safety = c.safety;
  if (!safety) return;
  const status = safetyStatus({ ...x, preset }, safety);
  const latched = latchSafety(safety, status, x.dayKey, x.now);
  if (latched === safety) return;
  patchAccount(accountId, (a) => ({ ...a, challenge: { ...a.challenge!, safety: latched } }));
  syncChallengeCopy();
  const total = status.reachedNow === "max";
  const pct = total ? safety.maxPct : safety.dailyPct;
  const firmRoom = Math.max(0, x.equity - (total ? x.firmMaxFloor : x.firmDailyFloor));
  const locks = safety.mode === "lock";
  emit({
    tone: "neutral",
    title: `Your ${pct}% ${total ? "total" : "daily"} safety stop is reached`,
    detail: `Equity is ${money(x.equity)}; ${preset.firmName}'s own limit is still ${money(firmRoom)} away. ${
      locks
        ? total
          ? "New trades wait until you change your stop: take a break and review your trades."
          : `New trades wait until the firm's day resets (${resetText(preset)}).`
        : "You chose to be warned only: this is a good moment to stop for today."
    } Open trades keep their own stops.`,
    link: { href: `/challenges/${accountId}`, label: "See your challenge" },
  });
}

/**
 * Set or switch off your own safety stop on a challenge account. Saving
 * starts it fresh (anything reached before is cleared, and checked again at
 * the next price). Returns why the numbers can't be used, or null when saved.
 */
export function setChallengeSafety(
  accountId: string,
  safety: Pick<SafetyStop, "dailyPct" | "maxPct" | "mode"> | null,
): string | null {
  const info = loadAccounts().list.find((a) => a.id === accountId);
  const c = info?.challenge;
  const preset = c && presetById(c.preset);
  if (!c || !preset) return "This isn't a challenge account.";
  if (safety) {
    const problem = safetyProblem(safety, preset);
    if (problem) return problem;
    if (safety.dailyPct === undefined && safety.maxPct === undefined)
      return "Set a daily stop, a total stop, or both.";
  }
  patchAccount(accountId, (a) => {
    const next = { ...a.challenge! };
    if (safety)
      next.safety = { dailyPct: safety.dailyPct, maxPct: safety.maxPct, mode: safety.mode };
    else delete next.safety;
    return { ...a, challenge: next };
  });
  if (accountId === loadAccounts().active) {
    syncChallengeCopy();
    trackChallenge(load()); // reached already? say so now, not at the next price
  }
  return null;
}

/** Why a challenge account can't trade right now (null = it can, or not a challenge). */
function challengeLock(info: PaperAccountInfo, symbol?: string, now = Date.now()): string | null {
  const c = info.challenge;
  if (!c) return null;
  if (c.failedAt)
    return "This challenge failed, so the account is read-only, like at the firm. Start a new try from Challenges.";
  if (c.passedAt)
    return c.phase === 0
      ? "This account is closed."
      : "You passed this phase. Open the next one from the challenge panel.";
  const p = presetById(c.preset);
  // The firm's news rule first: it also blocks closing by hand (challengeCloseBlocked).
  const news = challengeNewsLock(info, symbol, now);
  if (news) return news;
  // Your own safety stop, reached and holding (lock mode): new orders wait.
  const safety = c.safety;
  if (safety && safetyHoldsFill(safety, p, now)) {
    const total = !!(safety.hitMax && safety.maxPct);
    return safetyLockText(total ? "max" : "daily", (total ? safety.maxPct : safety.dailyPct)!);
  }
  return null;
}

/** The firm's news window for this market, in plain words (null = outside it, or no such rule). */
function challengeNewsLock(
  info: PaperAccountInfo,
  symbol?: string,
  now = Date.now(),
): string | null {
  const c = info.challenge;
  const p = c && presetById(c.preset);
  if (!c || !p) return null;
  // FTMO: news is free during the challenge, restricted on the funded account.
  const mins =
    c.phase === 0 ? (p.newsMinutesFunded ?? p.newsMinutesEachSide) : p.newsMinutesEachSide;
  if (symbol && mins > 0) {
    const times = bigEventsSoon(
      getCalendarEvents(),
      now - mins * 60_000,
      currenciesFor(symbol),
      2 * mins * 60_000,
    ).map((e) => e.at);
    if (inNewsWindow(times, now, mins))
      return `${p.firmName} ${p.name}${c.phase === 0 ? " (funded)" : ""}: no opening or closing trades ${mins} minutes before and after big news for this market. Try again in a few minutes.`;
  }
  return null;
}

/**
 * Import trades from another platform into a history-only account, then
 * switch to it so the Journal and Dashboard show them. Adding to an account
 * you imported before skips trades it already has (same ticket), so
 * importing the same file twice never doubles anything.
 */
export function importHistory(h: {
  name: string;
  source: string;
  currency?: string;
  startingBalance: number;
  /** The balance at the end (the broker's own figure, when the file has it). */
  balance: number;
  trades: ClosedTrade[];
  /** Deposits and withdrawals after the start (shown on the balance, not counted as profit). */
  cashFlows?: { at: number; amount: number }[];
  /** Add to this imported account instead of making a new one. */
  into?: string;
}): { id: string; added: number; duplicates: number } {
  const a = loadAccounts();
  const target = h.into ? a.list.find((x) => x.id === h.into && x.imported) : undefined;
  if (target) {
    const s = peekAccount(target.id);
    const have = new Set(s.closed.map((t) => t.id));
    const fresh = h.trades.filter((t) => !have.has(t.id));
    const closed = [...s.closed, ...fresh].sort((x, y) => x.closedAt - y.closedAt);
    const next: PaperState = {
      ...s,
      closed,
      balance: s.balance + fresh.reduce((sum, t) => sum + t.pnl, 0),
    };
    try {
      localStorage.setItem(keyFor(target.id), JSON.stringify(next));
    } catch {}
    if (target.id === a.active) state = next;
    // New deposits / withdrawals from this file (the same one never counts twice).
    const flows = target.imported?.cashFlows ?? [];
    const key = (f: { at: number; amount: number }) => `${f.at}:${f.amount}`;
    const seen = new Set(flows.map(key));
    const newFlows = (h.cashFlows ?? []).filter((f) => !seen.has(key(f)));
    next.balance += newFlows.reduce((sum, f) => sum + f.amount, 0);
    try {
      localStorage.setItem(keyFor(target.id), JSON.stringify(next));
    } catch {}
    commitAccounts({
      active: target.id,
      list: a.list.map((x) =>
        x.id === target.id && x.imported
          ? { ...x, imported: { ...x.imported, cashFlows: [...flows, ...newFlows] } }
          : x,
      ),
    });
    reloadActive();
    return { id: target.id, added: fresh.length, duplicates: h.trades.length - fresh.length };
  }
  const id = uid();
  const clean = h.name.trim().slice(0, 24) || "Imported history";
  const closed = [...h.trades].sort((x, y) => x.closedAt - y.closedAt);
  try {
    localStorage.setItem(
      keyFor(id),
      JSON.stringify({
        ...INITIAL,
        startingBalance: h.startingBalance,
        balance: h.balance,
        closed,
      }),
    );
  } catch {}
  commitAccounts({
    active: id,
    list: [
      ...a.list,
      {
        id,
        name: clean,
        imported: {
          source: h.source,
          at: Date.now(),
          currency: h.currency,
          cashFlows: h.cashFlows ?? [],
        },
      },
    ],
  });
  reloadActive();
  emit({
    tone: "neutral",
    title: `${closed.length.toLocaleString("en-US")} trades imported`,
    detail: `${clean} is ready. Open the Journal to study them.`,
    link: { href: "/journal", label: "Open the Journal" },
  });
  return { id, added: closed.length, duplicates: 0 };
}

/** Any account's saved state, without switching to it. */
export function peekAccount(id: string): PaperState {
  if (id === loadAccounts().active) return load();
  try {
    const raw = localStorage.getItem(keyFor(id));
    return raw ? readState(raw) : INITIAL;
  } catch {
    return INITIAL;
  }
}

/** Can you graduate to Apex now? (Reads your accounts and record.) */
export function apexAccessNow(now = Date.now()): ApexAccess {
  const list = loadAccounts().list;
  const wild = list.find(isLiveWild);
  const ws = wild ? peekAccount(wild.id) : undefined;
  return apexAccess({
    wild: wild?.wild,
    wildStart: ws?.startingBalance ?? 0,
    wildBalance: ws?.balance ?? 0,
    wildOpen: ws ? ws.positions.length + ws.pending.length : 0,
    wildTradeTimes: ws ? ws.closed.map((t) => t.openedAt) : [],
    lastApexBlownAt: getWildRecord().find((e) => e.level === "apex" && e.how === "blown")?.endedAt,
    hasLiveApex: list.some(isLiveApex),
    now,
  });
}

/**
 * Graduate: your Wild account's money moves into a new Apex account, locked
 * from the first second. The Wild account closes as a win on your record.
 * `monthly`: the deposit that arrives every month (0 = none), set once.
 */
export function graduateToApex(opts: { name: string; meaning?: string; monthly: number }) {
  const access = apexAccessNow();
  const wild = loadAccounts().list.find(isLiveWild);
  if (!access.ok || !wild?.wild) {
    emit({
      tone: "loss",
      title: "Apex isn't open to you yet",
      detail: access.ok ? "First you need a Wild account that's still alive." : access.reason,
    });
    return;
  }
  const now = Date.now();
  const ws = peekAccount(wild.id);
  // The money leaves Wild...
  const emptied = { ...ws, balance: 0 };
  if (wild.id === loadAccounts().active) state = emptied;
  try {
    localStorage.setItem(keyFor(wild.id), JSON.stringify(emptied));
  } catch {}
  patchAccount(wild.id, (x) => ({ ...x, wild: { ...x.wild!, graduatedAt: now } }));
  addWildRecord({
    name: wild.name,
    startingBalance: ws.startingBalance,
    since: wild.wild.since,
    endedAt: now,
    how: "graduated",
    finalBalance: access.amount,
    locked: !!wild.wild.lockedAt,
  });
  // ...and opens Apex.
  addAccount(opts.name || "Apex", Math.round(access.amount * 100) / 100, {
    since: now,
    lockedAt: now,
    apex: true,
    meaning: opts.meaning?.trim().slice(0, 60) || undefined,
    monthly: opts.monthly > 0 ? opts.monthly : undefined,
  });
}

/**
 * Apex monthly deposits: each monthly anniversary of the account, the amount
 * you set once arrives. It also raises what counts as "put in" (the 30% line).
 */
export function settleApexDeposits(now = Date.now()) {
  const info = activeAccountInfo();
  const w = info.wild;
  if (!w?.apex || !w.monthly || w.blownAt) return;
  const due = depositsDue(w.since, now);
  const paid = w.depositsPaid ?? 0;
  if (due <= paid) return;
  const fresh = Array.from({ length: due - paid }, (_, i) => ({
    at: depositTime(w.since, paid + i + 1),
    amount: w.monthly!,
  }));
  const total = fresh.reduce((x, d) => x + d.amount, 0);
  patchAccount(info.id, (x) => ({
    ...x,
    wild: { ...x.wild!, depositsPaid: due, deposits: [...(x.wild!.deposits ?? []), ...fresh] },
  }));
  const s = load();
  commit({ ...s, balance: s.balance + total, startingBalance: s.startingBalance + total });
  emit({
    tone: "profit",
    title: `Monthly deposit: +$${total.toLocaleString("en-US")}`,
    detail: "Your savings arrived in Apex, like a real deposit. It can't be changed.",
  });
}

/** Apex: today's net result and when the last loss closed. */
function apexToday(s: PaperState) {
  const todayPnl = s.closed.filter((t) => isToday(t.closedAt)).reduce((x, t) => x + t.pnl, 0);
  const lastLossAt = s.closed.find((t) => t.pnl < 0)?.closedAt;
  return { todayPnl, lastLossAt };
}

export function renameAccount(id: string, name: string) {
  const a = loadAccounts();
  const clean = name.trim().slice(0, 24);
  if (!clean) return;
  commitAccounts({ ...a, list: a.list.map((x) => (x.id === id ? { ...x, name: clean } : x)) });
}

/** Delete an account that is not the active one (its trades and history go with it). */
export function deleteAccount(id: string) {
  const a = loadAccounts();
  if (id === a.active || a.list.length <= 1) return;
  if (a.list.find((x) => x.id === id)?.wild?.lockedAt) return; // locked Wild accounts stay forever
  const c = a.list.find((x) => x.id === id)?.challenge;
  if (c && !c.failedAt && !c.passedAt) return; // a challenge in progress stays until it ends
  try {
    localStorage.removeItem(keyFor(id));
  } catch {}
  commitAccounts({ ...a, list: a.list.filter((x) => x.id !== id) });
}

/** Show a notification (toast) from outside the engine, e.g. a rejected order. */
export function notify(event: Omit<EngineEvent, "id">) {
  emit(event);
}

/** Why an order wasn't placed, in the same message box as everything else the engine says. */
export function sayNotPlaced(reason: string) {
  emit({ tone: "loss", title: "Order not placed", detail: reason });
}

function emit(event: Omit<EngineEvent, "id">) {
  const e = { ...event, id: uid() };
  eventListeners.forEach((l) => l(e));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const uid = () => Math.random().toString(36).slice(2, 10);

/** Current account state, for non-React code (tests, background checks). */
export function getPaperState(): PaperState {
  return load();
}

/** The whole paper account. Server render / hydration see the empty starting account. */
export function usePaperAccount(): PaperState {
  return useSyncExternalStore(subscribe, load, () => INITIAL);
}

/** Listen for fills, closes and cancellations (for toasts). */
export function onEngineEvent(listener: (e: EngineEvent) => void) {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

// ---------------------------------------------------------------------------
// Maths shared by the UI
// ---------------------------------------------------------------------------

/** Live P&L as brokers show it: valued at the price you'd close at (incl. spread). */
export function markPnl(
  p: Pick<Position, "side" | "entry" | "size" | "swap" | "symbol">,
  mid: number,
) {
  // Like MT5: open P&L includes the swap charged so far.
  return unrealizedPnl(p, exitPrice(p.side, mid, p.symbol)) + (p.swap ?? 0);
}

/**
 * Charge swap for every rollover (crypto 00:00 UTC, forex 5pm New York) a position has stayed open
 * through and not been charged for yet. Safe to call often: each night is
 * charged once. Also catches up nights missed while the app was closed.
 */
export function settleSwaps(now = Date.now()) {
  const s = load();
  let changed = false;
  const positions = s.positions.map((p) => {
    const changedBefore = changed;
    const nights = rolloversBetween(p.openedAt, now, p.symbol);
    const due = nights - (p.swapNights ?? 0);
    if (due <= 0) return p;
    changed = true;
    const charge = swapPerNight(valueUsd(p.symbol, p.size, p.entry), p.symbol) * due;
    // No helper rate for a cross pair right now: charge these nights next time.
    if (!Number.isFinite(charge)) {
      changed = changedBefore;
      return p;
    }
    emit({
      tone: "loss",
      kind: "swap",
      title: "Overnight swap charged",
      detail: `${marketInfo(p.symbol)?.displayName ?? p.symbol} ${charge < 0 ? "−" : "+"}$${Math.abs(charge).toFixed(2)}${due > 1 ? ` (${due} nights)` : ""}`,
    });
    return { ...p, swap: (p.swap ?? 0) + charge, swapNights: nights };
  });
  if (changed) commit({ ...s, positions });
}

/** Profit or loss of a position at `price`, before exit fees. */
export function unrealizedPnl(
  p: Pick<Position, "side" | "entry" | "size"> & { symbol?: string },
  price: number,
) {
  return positionPnl(p, price);
}

const isToday = (ms: number) => new Date(ms).toDateString() === new Date().toDateString();

/**
 * Today's hard limits: your active plan's rules (set on the plan page), or
 * Jaguar's safe defaults when no plan is active.
 */
export function dailyLimits(startingBalance: number) {
  const c = activeAccountInfo()?.challenge;
  if (c) return challengeLimits(startingBalance, c);
  if (activeAccountInfo()?.mentorClass && getPlanState().riskSetAt === undefined)
    return MENTOR_ONLY_LIMITS;
  return limitsFor(startingBalance, getActivePlan()?.risk);
}

/**
 * On a class account the mentor's rules apply (checked in classes/student/order-check.ts).
 * A student who never chose guardrails of their own has none here: Jaguar's starting
 * numbers would lock them after 3 trades when the mentor allows 5. Guardrails they did
 * choose still count on this account too.
 */
const MENTOR_ONLY_LIMITS = {
  maxTrades: Infinity,
  lossPercent: 0,
  lossLimit: Infinity,
  maxRiskPercent: 100,
  locks: false,
  profitTarget: Infinity,
  profitLocks: false,
  fromPlan: false,
};

/**
 * In a challenge only the firm's rules count: its daily loss for the panels,
 * and none of Jaguar's own caps (trades per day, risk per trade, locks).
 */
function challengeLimits(startingBalance: number, c: ChallengeInfo) {
  const p = presetById(c.preset);
  const lossPercent = p?.dailyLossPct ?? 0;
  return {
    maxTrades: Infinity,
    lossPercent,
    lossLimit: (startingBalance * lossPercent) / 100,
    maxRiskPercent: 100,
    locks: false,
    profitTarget: Infinity,
    profitLocks: false,
    fromPlan: false,
  };
}

/** The limits for these guardrails (undefined = no plan: Jaguar's safe defaults). */
function limitsFor(startingBalance: number, risk: RiskControls | undefined) {
  if (!risk)
    return {
      maxTrades: DEFAULT_GUARDRAILS.maxTradesPerDay,
      lossPercent: DEFAULT_GUARDRAILS.dailyLossPercent,
      lossLimit: maxDailyLoss(startingBalance),
      maxRiskPercent: DEFAULT_GUARDRAILS.maxRiskPerTradePercent,
      locks: true,
      profitTarget: Infinity,
      profitLocks: false,
      fromPlan: false,
    };
  // Your guardrails: 0 = switched off (no limit).
  return {
    maxTrades: risk.maxTradesPerDay > 0 ? risk.maxTradesPerDay : Infinity,
    lossPercent: risk.dailyLossPct,
    lossLimit: risk.dailyLossPct > 0 ? (startingBalance * risk.dailyLossPct) / 100 : Infinity,
    maxRiskPercent: risk.riskPerTradePct > 0 ? risk.riskPerTradePct : 100,
    /** false = "just warn me": the limits show as warnings instead of locking trading. */
    locks: risk.limitMode === "lock",
    /** Daily profit target in dollars (Infinity = off), and whether reaching it locks. */
    profitTarget:
      (risk.dailyProfitPct ?? 0) > 0 ? (startingBalance * risk.dailyProfitPct!) / 100 : Infinity,
    profitLocks: risk.profitMode === "lock",
    fromPlan: true,
  };
}

/** dailyLimits() that re-renders when the active plan or account changes. */
export function useDailyLimits() {
  // Read the plan from the store snapshot (not storage directly), so the first
  // render matches the server's and hydration doesn't break.
  const { plans, activeId, riskSetAt } = usePlans();
  const accounts = useAccounts();
  const start = usePaperAccount().startingBalance;
  const risk = plans.find((p) => p.id === activeId)?.risk;
  const active = accounts.list.find((x) => x.id === accounts.active);
  if (active?.challenge) return challengeLimits(start, active.challenge);
  if (active?.mentorClass && riskSetAt === undefined) return MENTOR_ONLY_LIMITS;
  return limitsFor(start, risk);
}

/** Today's numbers for the guardrails. Pure: pass the state in. */
export function todayStats(s: PaperState) {
  const closedToday = s.closed.filter((t) => isToday(t.closedAt));
  const realizedPnl = closedToday.reduce((sum, t) => sum + t.pnl, 0);
  // A trade counts the moment it opens (closed today, still open, from today).
  const tradesToday =
    s.positions.filter((p) => isToday(p.openedAt)).length +
    s.closed.filter((t) => isToday(t.openedAt)).length;
  const lossUsed = Math.max(0, -realizedPnl);
  return {
    realizedPnl,
    tradesToday,
    lossUsed,
    lossLimit: dailyLimits(s.startingBalance).lossLimit,
    lossLeft: Math.max(0, dailyLimits(s.startingBalance).lossLimit - lossUsed),
  };
}

/** Balance set aside as margin: open positions + pending orders (value / leverage). */
export function usedMargin(s: PaperState) {
  const m = (symbol: string, size: number, price: number, lev = 1) =>
    valueUsd(symbol, size, price) / lev;
  return (
    s.positions.reduce((sum, p) => sum + m(p.symbol, p.size, p.entry, p.leverage), 0) +
    s.pending.reduce((sum, o) => sum + m(o.symbol, o.size, o.price, o.leverage), 0)
  );
}

/** Margin held by OPEN positions only (what brokers use for margin level). */
export function positionMargin(s: PaperState) {
  // A cross pair before its helper rate arrives counts once it can be valued:
  // new orders wait meanwhile (placeOrder), so nothing opens on a wrong margin.
  return s.positions.reduce(
    (sum, p) => sum + finite(valueUsd(p.symbol, p.size, p.entry) / (p.leverage ?? 1)),
    0,
  );
}

/** Balance still available to open new positions. */
/** Open P&L of all positions at the current live prices, closing side of the spread. */
export function openPnlNow(s: PaperState) {
  return s.positions.reduce((sum, p) => {
    const t = getLiveTick(p.symbol);
    return t ? sum + finite(markPnl(p, t.price)) : sum;
  }, 0);
}

/**
 * Free margin, the broker way: EQUITY (balance + open P&L) minus margin used.
 * Profit on open trades raises it; losses lower it.
 */
export function freeMargin(s: PaperState, openPnl = openPnlNow(s)) {
  return Math.max(0, s.balance + openPnl - usedMargin(s));
}

/** Why trading is locked right now, or null when it's open. */
export function lockReason(s: PaperState, symbol?: string): string | null {
  // Challenges: only the firm's rules apply (no Jaguar guardrails or plan locks).
  if (activeAccountInfo().challenge) return challengeLock(activeAccountInfo(), symbol);
  if (activeAccountInfo().imported)
    return "This account holds the history you imported. Study it in the Journal and Dashboard; place new trades on a practice account.";
  if (activeAccountInfo().wild?.graduatedAt)
    return "This Wild account graduated to Apex: its money moved there. Trade on your Apex account.";
  if (activeAccountInfo().wild?.blownAt)
    return activeAccountInfo().wild?.lockedAt
      ? "This Wild account is blown and locked: it stays on your record as it is. Start a new account to keep trading."
      : "This Wild account is blown. Reset it (it goes on your record) to trade again.";
  if (activeAccountInfo().wild?.apex) {
    const block = apexOrderBlock({
      balance: s.balance,
      ...apexToday(s),
      lossAtStop: 0,
      now: Date.now(),
    });
    if (block) return block;
  }
  const limits = dailyLimits(s.startingBalance);
  if (limits.profitLocks && todayStats(s).realizedPnl >= limits.profitTarget)
    return `Daily profit target reached (+$${limits.profitTarget.toLocaleString("en-US")}). You chose to stop here and keep it. Trading resumes tomorrow.`;
  if (!limits.locks) return null; // "just warn me" (shown on the Trade screen)
  const t = todayStats(s);
  if (t.lossUsed >= t.lossLimit)
    return `Daily loss limit reached ($${t.lossLimit.toLocaleString("en-US")}). Trading resumes tomorrow.`;
  const { maxTrades } = dailyLimits(s.startingBalance);
  if (t.tradesToday >= maxTrades)
    return `You've taken ${maxTrades} trades today, your daily max. Trading resumes tomorrow.`;
  return null;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type OrderRequest = {
  symbol: string;
  displayName: string;
  side: Side;
  type: "market" | "limit" | "stop";
  /** Fill price for market orders (live ask/bid), trigger price otherwise. */
  price: number;
  size: number;
  stopLoss: number;
  takeProfit?: number;
  leverage: number;
  /** Split take-profit (see split-targets.ts). */
  parts?: { price: number; share: number }[];
  beAfterFirst?: boolean;
  /** "I'm wrong if..." (optional). */
  wrongIf?: string;
  forClass?: ClassTag;
};

/** Split fields for a new position (none when the order has no parts). */
const splitFields = (o: {
  size: number;
  parts?: { price: number; share: number }[];
  beAfterFirst?: boolean;
}) =>
  o.parts?.length
    ? { startSize: o.size, parts: o.parts.map((x) => ({ ...x })), beAfterFirst: o.beAfterFirst }
    : {};

/** Open a market position now, at req.price. */
function openMarket(req: OrderRequest) {
  const s = load();
  const label = `${req.size} ${req.displayName.split("/")[0]}`;
  const fee = sideFee(req.symbol, req.size, req.price);
  const id = uid();
  captureEntry(id, req.symbol); // journal: remember the chart (your drawings) + plan at entry
  clearTicks(); // the next trade starts with a fresh checklist
  commit({
    ...s,
    balance: s.balance - fee,
    positions: [
      ...s.positions,
      {
        id,
        symbol: req.symbol,
        side: req.side,
        size: req.size,
        entry: req.price,
        entryType: "market",
        stopLoss: req.stopLoss,
        initialStopLoss: req.stopLoss,
        takeProfit: req.takeProfit,
        initialTakeProfit: req.takeProfit,
        balanceAtOpen: s.balance,
        leverage: req.leverage,
        openedAt: Date.now(),
        ...splitFields(req),
        ...(req.wrongIf ? { wrongIf: req.wrongIf } : {}),
        ...(req.forClass ? { forClass: req.forClass } : {}),
      },
    ],
  });
  emit({
    tone: "neutral",
    kind: "filled",
    title: `${req.side === "buy" ? "Bought" : "Sold"} ${label}`,
    detail: `${req.displayName} filled at ${req.price.toLocaleString("en-US")}`,
  });
}

/**
 * Apex market orders: like a real broker, the order takes a moment and fills
 * at the price when it arrives, with a wider spread around big news.
 */
function apexMarketFill(req: OrderRequest) {
  emit({
    tone: "neutral",
    title: "Order sent",
    detail: "Apex fills like a real broker: about a second, at the price when it arrives.",
  });
  const accountId = activeAccountInfo().id;
  setTimeout(() => {
    if (activeAccountInfo().id !== accountId) return;
    const tick = getLiveTick(req.symbol);
    let price = req.price;
    if (tick) {
      const q = brokerQuote(tick.price, req.symbol);
      price = req.side === "buy" ? q.ask : q.bid;
    }
    // The quote already carries any news or rollover spread (news-spread.ts), as for every account.
    const wide = spreadWidening(req.symbol, Date.now());
    if ("why" in wide)
      emit({
        tone: "loss",
        title: wide.why === "news" ? "News spread" : "Rollover spread",
        detail: `${wide.why === "news" ? "A big report is due or just out" : "It's the daily rollover"}, so the spread is ${wide.factor}× wider, like at a real broker.`,
      });
    // The stop must still be on the losing side of the real fill.
    if (req.side === "buy" ? req.stopLoss >= price : req.stopLoss <= price) {
      emit({
        tone: "loss",
        title: "Order not filled",
        detail: "Price moved past your stop while the order was on its way. Nothing was opened.",
      });
      return;
    }
    openMarket({ ...req, price });
  }, APEX_FILL_DELAY_MS);
}

/** Returns an error message, or null when the order was accepted. */
/** Prices are late (slow connection): no trading by hand until they're live again. */
const SLOW_TEXT =
  "Your connection is slow, so prices are late. Jaguar waits until they're live again, so you never trade at an old price.";
function slowBlocked(symbol: string, say = true): boolean {
  const now = Date.now();
  if (!sourceSlowNow(sourceOf(symbol), now) && gapFrom(symbol) === undefined) return false;
  if (say) emit({ tone: "loss", title: "Waiting for live prices", detail: SLOW_TEXT });
  return true;
}

export function placeOrder(req: OrderRequest): string | null {
  const s = load();
  if (slowBlocked(req.symbol, false)) return SLOW_TEXT;
  if (!canPriceInUsd(req.symbol)) return CROSS_RATE_TEXT(req.symbol);
  const unpriced = s.positions.find((p) => !canPriceInUsd(p.symbol));
  if (unpriced) return CROSS_RATE_TEXT(unpriced.symbol);
  const locked = lockReason(s, req.symbol);
  if (locked) return locked;
  const challenge = activeAccountInfo().challenge;
  // Firms ban hedging: no buy and sell open on the same market at once.
  if (
    challenge &&
    [...s.positions, ...s.pending].some((p) => p.symbol === req.symbol && p.side !== req.side)
  )
    return "Hedging isn't allowed in this challenge: you already have a trade the other way on this market. Close it first.";
  // Your own news lock (Settings): no new orders around big news for this market.
  const nl = readNewsLock();
  if (nl.lock && !challenge) {
    const e = newsLockEvent(getCalendarEvents(), Date.now(), req.symbol, nl.minutes);
    if (e) return newsLockMessage(e, nl.minutes);
  }
  if (valueUsd(req.symbol, req.size, req.price) / req.leverage > freeMargin(s))
    return "Not enough free margin for this position.";
  if (activeAccountInfo().wild?.apex) {
    const lossAtStop = Math.abs(
      positionPnl(
        { side: req.side, entry: req.price, size: req.size, symbol: req.symbol },
        req.stopLoss,
      ),
    );
    const block = apexOrderBlock({
      balance: s.balance,
      ...apexToday(s),
      lossAtStop,
      now: Date.now(),
    });
    if (block) return block;
    if (req.type === "market") {
      apexMarketFill(req);
      return null;
    }
  }

  const label = `${req.size} ${req.displayName.split("/")[0]}`;
  if (req.type === "market") {
    openMarket(req);
  } else {
    commit({
      ...s,
      pending: [
        ...s.pending,
        {
          id: uid(),
          symbol: req.symbol,
          side: req.side,
          type: req.type,
          price: req.price,
          size: req.size,
          stopLoss: req.stopLoss,
          takeProfit: req.takeProfit,
          leverage: req.leverage,
          createdAt: Date.now(),
          plan: planSnapshot(),
          parts: req.parts,
          beAfterFirst: req.beAfterFirst,
          ...(req.wrongIf ? { wrongIf: req.wrongIf } : {}),
          ...(req.forClass ? { forClass: req.forClass } : {}),
        },
      ],
    });
    emit({
      tone: "neutral",
      kind: "placed",
      title: `${req.type === "limit" ? "Limit" : "Stop"} ${req.side} placed`,
      detail: `${label} ${req.displayName} at ${req.price.toLocaleString("en-US")}`,
    });
    clearTicks();
  }
  return null;
}

/** Apex: ". That's 4% of my rent for a year." after a loss, if you said what the money is. */
function apexMeaning(pnl: number, deposit: number) {
  const w = activeAccountInfo().wild;
  if (!w?.apex || pnl >= 0) return "";
  const line = lossInLife(-pnl, deposit, w.meaning);
  return line ? `. ${line}` : "";
}

function closeIn(
  s: PaperState,
  id: string,
  price: number,
  reason: CloseReason,
  at = Date.now(),
): PaperState {
  const p = s.positions.find((x) => x.id === id);
  if (!p) return s;
  captureExit(id, p.symbol); // journal: add what you drew while the trade was open
  const gross = unrealizedPnl(p, price);
  // Split take-profit: parts already closed belong to this same trade.
  const done = (p.parts ?? []).flatMap((x) => (x.done ? [x.done] : []));
  const fullSize = p.startSize ?? p.size;
  const entryFee = sideFee(p.symbol, fullSize, p.entry);
  const exitFee = sideFee(p.symbol, p.size, price);
  const swap = p.swap ?? 0;
  const partsPnl = done.reduce((a, d) => a + d.pnl, 0);
  const partsFees = done.reduce((a, d) => a + d.fee, 0);
  const avgExit = done.length
    ? (done.reduce((a, d) => a + d.price * d.size, 0) + price * p.size) / fullSize
    : price;
  const pnl = gross - entryFee - exitFee + swap + partsPnl;
  // A cross pair whose helper rate is unknown right now: don't close at a
  // made-up dollar amount; the next price (or the catch-up) closes it.
  if (!Number.isFinite(pnl)) return s;
  const trade: ClosedTrade = {
    ...p,
    size: fullSize,
    exit: avgExit,
    closedAt: at,
    reason,
    fees: entryFee + exitFee + partsFees,
    swap,
    pnl,
    // Cross pairs: 1R in dollars at the rate of the day, kept so the journal's R never needs a rate later.
    ...(helperOf(p.symbol) ? { riskUsd: riskAtStopUsd(p) } : {}),
  };
  const word =
    reason === "take-profit"
      ? "Take profit hit"
      : reason === "stop-loss"
        ? "Stop loss hit"
        : reason === "stop-out"
          ? "Stop out: margin level fell below 50%"
          : reason === "rule-break"
            ? "Closed: challenge rule broken"
            : "Position closed";
  emit({
    tone: trade.pnl >= 0 ? "profit" : "loss",
    kind: reason === "take-profit" ? "tp" : reason === "stop-loss" ? "sl" : "closed",
    title: word,
    detail:
      `${marketInfo(p.symbol)?.displayName ?? p.symbol} ${trade.pnl >= 0 ? "+" : "−"}$${Math.abs(trade.pnl).toFixed(2)} · took ${formatDuration(trade.closedAt - p.openedAt)} · saved to your journal` +
      apexMeaning(trade.pnl, s.startingBalance),
    // Every closed trade is journaled automatically (charts included); this invites the review.
    link: { href: `/journal/${trade.id}`, label: "Review it" },
    tradeId: trade.id,
  });
  return {
    ...s,
    // Entry fee was already taken at open; settle the trade and the exit fee now.
    balance: s.balance + gross - exitFee + swap,
    positions: s.positions.filter((x) => x.id !== id),
    closed: [trade, ...s.closed].slice(0, 500),
  };
}

/** Close at market: `mid` is the live price; longs fill at the bid, shorts at the ask. */
export function closePosition(id: string, mid: number) {
  const p = load().positions.find((x) => x.id === id);
  if (p && (slowBlocked(p.symbol) || challengeCloseBlocked(p.symbol))) return;
  if (p) commit(closeIn(load(), id, exitPrice(p.side, mid, p.symbol), "manual"));
}

/** Challenges: no closing by hand inside the firm's news window (stops and targets still work). */
function challengeCloseBlocked(symbol: string): boolean {
  const info = activeAccountInfo();
  if (!info.challenge || info.challenge.failedAt) return false;
  // Only the firm's news rule stops a close; your own safety stop never does.
  const why = challengeNewsLock(info, symbol);
  if (!why) return false;
  emit({ tone: "loss", title: "Not closed: news window", detail: why });
  return true;
}

/**
 * Close part of a position by hand (25%, 50%, 75%). The part banks its profit
 * or loss now, like a split take-profit part; the rest keeps running with
 * its stop and target, and the journal still shows one trade. `share` of
 * 1 (or a part too small to leave anything) closes it all.
 */
export function closePartial(id: string, share: number, mid: number) {
  const s = load();
  const p = s.positions.find((x) => x.id === id);
  if (!p) return;
  if (challengeCloseBlocked(p.symbol)) return;
  const step = sizeStep(p.symbol);
  let size = p.size * Math.min(1, Math.max(0, share));
  size = step ? Math.floor(size / step + 1e-9) * step : Number(size.toFixed(8));
  if (!(size > 0)) return;
  if (size >= p.size - (step ?? 1e-8) / 2) return closePosition(id, mid);
  const price = exitPrice(p.side, mid, p.symbol);
  const at = Date.now();
  const gross = unrealizedPnl({ ...p, size }, price);
  const fee = sideFee(p.symbol, size, price);
  // A cross pair without its helper rate: say so rather than bank a made-up amount.
  if (!Number.isFinite(gross - fee)) {
    emit({ tone: "loss", title: "Not closed yet", detail: CROSS_RATE_TEXT(p.symbol) });
    return;
  }
  const startSize = p.startSize ?? p.size;
  const pos: Position = {
    ...p,
    size: p.size - size,
    startSize,
    parts: [
      ...(p.parts ?? []),
      {
        price,
        share: size / startSize,
        manual: true,
        done: { at, price, size, pnl: gross - fee, fee },
      },
    ],
  };
  const net = gross - fee;
  emit({
    tone: net >= 0 ? "profit" : "loss",
    kind: "closed",
    title: `${Math.round(share * 100)}% closed: ${net >= 0 ? "+" : "-"}$${Math.abs(net).toFixed(2)}`,
    detail: `${marketInfo(p.symbol)?.displayName ?? p.symbol}: the rest is still running with your stop and target.`,
  });
  commit({
    ...s,
    balance: s.balance + net,
    positions: s.positions.map((x) => (x.id === id ? pos : x)),
  });
}

/** Close every open position at its symbol's current price. */
export function closeAll(priceFor: (symbol: string) => number | undefined) {
  let s = load();
  for (const p of s.positions) {
    if (slowBlocked(p.symbol) || challengeCloseBlocked(p.symbol)) continue;
    const price = priceFor(p.symbol);
    if (price !== undefined) s = closeIn(s, p.id, exitPrice(p.side, price, p.symbol), "manual");
  }
  commit(s);
}

/**
 * Move an open position's stop loss and/or take profit (chart drag, breakeven).
 * `price` is the current market price: a stop must stay on the losing side of
 * it and a target on the winning side, or it would trigger instantly.
 * Returns an error message, or null when the change was saved.
 */
export function updatePosition(
  id: string,
  patch: { stopLoss?: number; takeProfit?: number; stopBeforeBreakeven?: number },
  price: number,
  opts: { confirmed?: boolean } = {},
): string | null {
  const s = load();
  const p = s.positions.find((x) => x.id === id);
  if (!p) return "That position is already closed.";
  // The risk checks below are in dollars: wait for a cross pair's helper rate.
  if (!canPriceInUsd(p.symbol)) return CROSS_RATE_TEXT(p.symbol);
  const buy = p.side === "buy";
  let error: string | null = null;
  const apexInfo = activeAccountInfo().wild;
  // Moved further from safety (any account): recorded on the trade.
  const widenedAny =
    patch.stopLoss !== undefined && !stopMoveAllowed(p.side, p.stopLoss, patch.stopLoss);
  const widened = widenedAny && !!apexInfo?.apex;
  const lossBefore = Math.max(0, -unrealizedPnl(p, p.stopLoss));
  const lossAfter =
    patch.stopLoss !== undefined ? Math.max(0, -unrealizedPnl(p, patch.stopLoss)) : lossBefore;
  const maxRisk = (s.balance * APEX_MAX_RISK_PERCENT) / 100;
  // Every account: your plan's risk per trade still counts after the trade is open.
  const limits = dailyLimits(s.startingBalance);
  const planUsd = (s.balance * limits.maxRiskPercent) / 100;
  const moreRisk = widenedAny && lossAfter > lossBefore + 0.005;
  const overPlan = moreRisk && limits.maxRiskPercent < 100 && lossAfter > planUsd + 0.005;
  /** The furthest stop that keeps the loss within the plan (losses move in a straight line). */
  const furthest = () => {
    const to = patch.stopLoss!;
    const f = (planUsd - lossBefore) / (lossAfter - lossBefore);
    return p.stopLoss + (to - p.stopLoss) * Math.max(0, Math.min(1, f));
  };
  if (widened && apexInfo?.looseStops === false)
    error =
      'Apex: you turned on "stops only get tighter". You can move it closer to safety, never further away. Switch it off on the Apex screen to move stops freely, with a warning.';
  else if (widened && lossAfter > maxRisk + 0.005)
    error = `That stop would risk $${lossAfter.toFixed(2)} (${((lossAfter / s.balance) * 100).toFixed(1)}% of your balance). Apex allows ${APEX_MAX_RISK_PERCENT}% a trade ($${maxRisk.toFixed(2)}). Move it closer, or close part of the trade.`;
  else if (overPlan && limits.locks)
    error = `That stop would risk $${lossAfter.toFixed(2)} (${((lossAfter / s.balance) * 100).toFixed(1)}% of your balance). ${limits.fromPlan ? "Your plan" : "Jaguar's safe default"} allows ${limits.maxRiskPercent}% a trade ($${planUsd.toFixed(2)}). The furthest your stop can go is ${furthest().toLocaleString("en-US", { maximumFractionDigits: p.entry >= 100 ? 2 : 5 })}, or close part of the trade first.`;
  else if (
    patch.stopLoss !== undefined &&
    (buy ? patch.stopLoss >= price : patch.stopLoss <= price)
  )
    error = `Stop loss must stay ${buy ? "below" : "above"} the current price.`;
  if (
    patch.takeProfit !== undefined &&
    (buy ? patch.takeProfit <= price : patch.takeProfit >= price)
  )
    error = `Take profit must stay ${buy ? "above" : "below"} the current price.`;
  if (error) {
    emit({ tone: "loss", title: "Level not moved", detail: error });
    return error;
  }
  // Any account: show the extra risk and wait for "Yes, move it".
  if (moreRisk && !opts.confirmed && widenAsker) {
    widenAsker({
      id,
      symbol: p.symbol,
      patch,
      price,
      lossBefore,
      lossAfter,
      balance: s.balance,
      limit: {
        pct: limits.maxRiskPercent,
        usd: planUsd,
        over: overPlan,
        fromPlan: limits.fromPlan,
      },
    });
    return null;
  }
  if (moreRisk)
    emit({
      tone: "loss",
      title: "Stop moved further away",
      detail: `This trade can now lose $${lossAfter.toFixed(2)} instead of $${lossBefore.toFixed(2)}. It's noted in your journal. Moving a stop "just a bit" again and again is how small losses become big ones.`,
    });
  const move: StopMove | undefined =
    widenedAny && patch.stopLoss !== undefined
      ? { at: Date.now(), from: p.stopLoss, to: patch.stopLoss, extra: lossAfter - lossBefore }
      : undefined;
  // Asking for more: recorded so the journal and Mirror can tell the truth later.
  const targetMove: TargetMove | undefined =
    "takeProfit" in patch && targetMovedFurther(p.side, p.takeProfit, patch.takeProfit)
      ? { at: Date.now(), from: p.takeProfit, to: patch.takeProfit, price }
      : undefined;
  commit({
    ...s,
    positions: s.positions.map((x) =>
      x.id === id
        ? {
            ...x,
            ...patch,
            ...(patch.stopLoss !== undefined || patch.takeProfit !== undefined
              ? { levelsAt: Date.now() }
              : {}),
            ...(move ? { stopMoves: [...(x.stopMoves ?? []), move] } : {}),
            ...(targetMove ? { targetMoves: [...(x.targetMoves ?? []), targetMove] } : {}),
          }
        : x,
    ),
  });
  const parts: string[] = [];
  if (patch.stopLoss !== undefined) parts.push(`SL → ${patch.stopLoss.toLocaleString("en-US")}`);
  if ("takeProfit" in patch)
    parts.push(
      patch.takeProfit === undefined
        ? "TP removed"
        : `TP → ${patch.takeProfit.toLocaleString("en-US")}`,
    );
  const what = parts.join(" · ");
  emit({ tone: "neutral", title: "Position updated", detail: what });
  return null;
}

/**
 * Modify a PENDING order (it hasn't filled, so its price can change too).
 * Same side rules as a new order: a buy's stop below its price, target above.
 * Returns an error message, or null when saved.
 */
export function updatePendingOrder(
  id: string,
  patch: { price: number; stopLoss: number; takeProfit?: number },
): string | null {
  const s = load();
  const o = s.pending.find((x) => x.id === id);
  if (!o) return "That order has already filled or been cancelled.";
  const buy = o.side === "buy";
  let error: string | null = null;
  if (!(patch.price > 0)) error = "Enter an order price.";
  else if (buy ? patch.stopLoss >= patch.price : patch.stopLoss <= patch.price)
    error = `Stop loss must be ${buy ? "below" : "above"} the order price.`;
  else if (
    patch.takeProfit !== undefined &&
    (buy ? patch.takeProfit <= patch.price : patch.takeProfit >= patch.price)
  )
    error = `Take profit must be ${buy ? "above" : "below"} the order price.`;
  if (error) return error;
  commit({ ...s, pending: s.pending.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  emit({
    tone: "neutral",
    title: "Order modified",
    detail: `${o.type === "limit" ? "Limit" : "Stop"} ${o.side} at ${patch.price.toLocaleString("en-US")}`,
  });
  return null;
}

export function cancelOrder(id: string) {
  const s = load();
  commit({ ...s, pending: s.pending.filter((o) => o.id !== id) });
  emit({ tone: "neutral", title: "Order cancelled", detail: "The pending order was removed." });
}

/** Start a fresh paper account (clears positions, orders and history). */
export function resetAccount(startingBalance = load().startingBalance) {
  const info = activeAccountInfo();
  if (info.challenge) {
    emit({
      tone: "loss",
      title: "Challenges can't be reset",
      detail: "Like at the firm, each try is its own account. Start a new try from Challenges.",
    });
    return;
  }
  if (info.wild?.lockedAt) {
    emit({
      tone: "loss",
      title: "Locked accounts can't be reset",
      detail: info.wild.apex
        ? "Apex is like a real account: no reset, no top-up, no fresh start. Only if it's blown does it close, and that stays on your record."
        : "Wild is like a real account: no reset, no top-up. Only if it's blown does it end, and that stays on your record. Make the next trade count.",
    });
    return;
  }
  if (info.wild) {
    // A Wild reset goes on your record (a blown account is already on it).
    const now = Date.now();
    const s = load();
    if (!info.wild.blownAt)
      addWildRecord({
        name: info.name,
        startingBalance: s.startingBalance,
        since: info.wild.since,
        endedAt: now,
        how: "reset",
        finalBalance: s.balance,
        locked: false,
      });
    patchAccount(info.id, (x) => ({ ...x, wild: { since: now } }));
  }
  commit({ ...INITIAL, startingBalance, balance: startingBalance });
  emit({
    tone: "neutral",
    title: "New paper account",
    detail: `Starting balance $${startingBalance.toLocaleString("en-US")}.`,
  });
}

/** A pending order becomes a position at `fill` (live, or found by catch-up at time `at`). */
function fillPendingIn(s: PaperState, o: PendingOrder, fill: number, at = Date.now()): PaperState {
  const fee = sideFee(o.symbol, o.size, fill);
  captureEntry(o.id, o.symbol, o.plan); // journal: chart + the plan checklist from when you placed it
  emit({
    tone: "neutral",
    kind: "entry",
    title: `${o.type === "limit" ? "Limit" : "Stop"} order filled: entry hit`,
    detail: `${o.side === "buy" ? "Bought" : "Sold"} ${o.size} at ${fill.toLocaleString("en-US")}`,
  });
  return {
    ...s,
    balance: s.balance - fee,
    pending: s.pending.filter((x) => x.id !== o.id),
    positions: [
      ...s.positions,
      {
        id: o.id,
        symbol: o.symbol,
        side: o.side,
        size: o.size,
        entry: fill,
        entryType: o.type,
        stopLoss: o.stopLoss,
        initialStopLoss: o.stopLoss,
        takeProfit: o.takeProfit,
        initialTakeProfit: o.takeProfit,
        balanceAtOpen: s.balance,
        leverage: o.leverage,
        openedAt: at,
        ...splitFields(o),
        ...(o.wrongIf ? { wrongIf: o.wrongIf } : {}),
        ...(o.forClass ? { forClass: o.forClass } : {}),
      },
    ],
  };
}

/** When each market's price was last seen live (this session). */
const lastLive = new Map<string, number>();

/**
 * A gap in prices (laptop asleep, tab closed, connection lost) must be
 * replayed from candles BEFORE live prices are used again. Otherwise the
 * first live price after the gap closes a trade at wherever price is now,
 * hours after its stop was really touched.
 */
const GAP_MS = 2 * 60_000;
/** Give up waiting for candles after this long (no internet for candles): use live prices. */
const GAP_WAIT_MAX = 5 * 60_000;
const gapSince = new Map<string, number>();
let catchUpRunner: (() => void) | null = null;
let lastAsk = 0;
/** The app registers how to run catch-up (it knows how to fetch candles). */
export function setCatchUpRunner(run: (() => void) | null) {
  catchUpRunner = run;
}

/** True while this market has trades or orders whose recent prices haven't been checked yet. */
export function waitingForCatchUp(s: PaperState, symbol: string, now: number): boolean {
  // A slow connection left a hole: replay it from real candles first.
  const gap = gapFrom(symbol);
  if (gap !== undefined) {
    const busy =
      s.positions.some((p) => p.symbol === symbol) || s.pending.some((o) => o.symbol === symbol);
    if (!busy) {
      clearGap(symbol, now);
    } else {
      const since = gapSince.get(symbol) ?? now;
      gapSince.set(symbol, since);
      // No candles for 5 minutes (they come over the same connection): go live again.
      if (now - since > GAP_WAIT_MAX) {
        clearGap(symbol, now);
        gapSince.delete(symbol);
        return false;
      }
      if (now - lastAsk > 3000) {
        lastAsk = now;
        catchUpRunner?.();
      }
      return true;
    }
  }
  const live = lastLive.get(symbol) ?? 0;
  let oldest = Infinity;
  for (const p of s.positions)
    if (p.symbol === symbol) oldest = Math.min(oldest, Math.max(p.openedAt, p.levelsAt ?? 0, live));
  for (const o of s.pending)
    if (o.symbol === symbol) oldest = Math.min(oldest, Math.max(o.createdAt, live));
  if (!Number.isFinite(oldest) || now - oldest <= GAP_MS) {
    gapSince.delete(symbol);
    return false;
  }
  const since = gapSince.get(symbol) ?? now;
  gapSince.set(symbol, since);
  if (now - since > GAP_WAIT_MAX) return false;
  if (now - lastAsk > 5000) {
    lastAsk = now;
    catchUpRunner?.();
  }
  return true;
}

/**
 * Catch up on prices missed while Jaguar wasn't watching (tab in the
 * background, laptop asleep, connection lost, app closed): fetch the candles
 * since each open trade and pending order was last checked and replay them,
 * like a broker's server would have (see catch-up.ts). Trades close at the
 * level and time price actually touched it. Returns how many things changed.
 */
export async function catchUpMissed(
  fetchCandles: (
    symbol: string,
    from: number,
    to: number,
    /** A short gap from a slow connection: the finest candles there are. */
    fine?: boolean,
  ) => Promise<{ candles: MidCandle[]; barMs: number }>,
): Promise<number> {
  const c = activeAccountInfo()?.challenge;
  if (c && !c.failedAt && !c.passedAt) return catchUpChallenge(fetchCandles);
  const now = Date.now();
  const start = load();
  const symbols = new Set([...start.positions, ...start.pending].map((x) => x.symbol));
  let changes = 0;
  for (const symbol of symbols) {
    const gap = gapFrom(symbol);
    const live = gapStart(symbol, gap);
    const st = load();
    const positions = st.positions
      .filter((p) => p.symbol === symbol)
      .map((p) => ({
        id: p.id,
        side: p.side,
        stopLoss: p.stopLoss,
        takeProfit: p.takeProfit,
        from: Math.max(p.openedAt, p.levelsAt ?? 0, live),
        ...catchParts(p),
      }));
    const orders = st.pending
      .filter((o) => o.symbol === symbol)
      .map((o) => ({
        id: o.id,
        side: o.side,
        type: o.type,
        price: o.price,
        stopLoss: o.stopLoss,
        takeProfit: o.takeProfit,
        from: Math.max(o.createdAt, live),
        ...catchParts(o),
      }));
    const from = Math.min(...positions.map((p) => p.from), ...orders.map((o) => o.from));
    if (!Number.isFinite(from)) {
      if (gap !== undefined) clearGap(symbol, now);
      continue;
    }
    if (gap === undefined && now - from < 2 * 60_000) continue; // live prices cover it
    let got: { candles: MidCandle[]; barMs: number };
    // A cross pair's helper candles (GBP/JPY needs USD/JPY), so each missed
    // stop or target is priced in dollars at its own minute, like the server.
    const via = helperOf(symbol);
    let helper: { candles: MidCandle[] } | undefined;
    try {
      got = await fetchCandles(symbol, from, now, gap !== undefined);
      if (via) helper = await fetchCandles(via, from, now, gap !== undefined);
    } catch {
      continue; // try again next time
    }
    if (via && !helper?.candles.length) continue; // never guessed: try again next time
    const helperPrices: CandlesBySymbol = new Map(via && helper ? [[via, helper]] : []);
    // Finished candles, starting after the moment each item was last checked. After a
    // slow connection the candle still forming counts too: its high and low are real.
    const done = got.candles.filter((c) =>
      gap !== undefined ? c.time < now : c.time + got.barMs <= now,
    );
    const events = missedEvents(done, got.barMs, orders, positions, (mid, at) =>
      brokerQuote(mid, symbol, at),
    );
    let s = load();
    for (const e of events) {
      // Cross pairs: the helper rate of this event's minute (no change for other markets).
      const atMinute = <T>(work: () => T): T =>
        via ? withRates(ratesAt(helperPrices, e.at), work) : work();
      if (e.kind === "fill") {
        const o = s.pending.find((x) => x.id === e.id);
        const c = activeAccountInfo().challenge;
        // Your safety stop as it stood at that minute (as the server's watcher does).
        const held = !!c && safetyHoldsFill(c.safety, presetById(c.preset), e.at);
        if (o && !held && !lockReason(s)) s = atMinute(() => fillPendingIn(s, o, e.price, e.at));
      } else if (e.kind === "part") {
        s = atMinute(() => takePartIn(s, e.id, e.index, e.at));
      } else if (s.positions.some((x) => x.id === e.id)) {
        s = atMinute(() => closeIn(s, e.id, e.price, e.reason, e.at));
        const t = s.closed.find((x) => x.id === e.id);
        if (t)
          emit({
            tone: "neutral",
            title:
              gap !== undefined
                ? "Closed while your connection was slow"
                : "Closed while Jaguar wasn't watching",
            detail: `${e.reason === "stop-loss" ? "Stop loss" : "Take profit"} hit at ${new Date(e.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: gap !== undefined ? "2-digit" : undefined })}, just like a broker would have closed it.`,
            link: { href: `/journal/${e.id}`, label: "See the trade" },
          });
      }
      changes++;
    }
    if (events.length)
      commit({ ...s, closed: [...s.closed].sort((a, b) => b.closedAt - a.closedAt) });
    if (gap !== undefined) {
      // Checked up to now from real candles: live prices count again.
      lastLive.set(symbol, now);
      clearGap(symbol, now);
      gapSince.delete(symbol);
    } else if (done.length)
      lastLive.set(symbol, Math.max(live, done[done.length - 1].time + got.barMs));
  }
  return changes;
}

/**
 * Where a replay after a slow connection starts: the last good moment,
 * rounded down to the candle it falls in (1 second for crypto, 1 minute for
 * forex), since prices before it were watched live.
 */
function gapStart(symbol: string, gap: number | undefined): number {
  const live = lastLive.get(symbol) ?? 0;
  if (gap === undefined) return live;
  const bar = isForex(symbol) ? 60_000 : 1000;
  return Math.floor(Math.min(gap, live || gap) / bar) * bar;
}

/**
 * Catch-up for a challenge account: the same replay as the server's minute
 * watcher (server-watch.ts), so stops, targets and the firm's loss limits are
 * applied in the order they happened. If a limit was touched while Jaguar
 * wasn't watching (tab asleep, another account open), the challenge fails at
 * that minute, like at the firm.
 */
async function catchUpChallenge(
  fetchCandles: (
    symbol: string,
    from: number,
    to: number,
    fine?: boolean,
  ) => Promise<{ candles: MidCandle[]; barMs: number }>,
): Promise<number> {
  syncChallengeCopy();
  const now = Date.now();
  const s0 = load();
  const symbols = [...new Set([...s0.positions, ...s0.pending].map((x) => x.symbol))];
  if (!symbols.length) return 0;
  // From the last live check of this account (prices seen while another account
  // was open don't count), else from the last live price of each market.
  const gaps = symbols.filter((x) => gapFrom(x) !== undefined);
  const checkedTo = Math.min(
    activeAccountInfo()?.challenge?.checkedAt ??
      Math.min(...symbols.map((x) => lastLive.get(x) ?? 0)),
    ...gaps.map((x) => gapStart(x, gapFrom(x))),
  );
  const w = watchFrom(s0, checkedTo);
  const prices = new Map<string, { candles: MidCandle[]; barMs: number }>();
  for (const symbol of symbols) {
    const from = Math.min(
      ...[...w.positions, ...w.orders].filter((x) => x.symbol === symbol).map((x) => x.from),
    );
    const gap = gaps.includes(symbol);
    if (!Number.isFinite(from) || (!gap && now - from < 2 * 60_000)) continue; // live covers it
    try {
      const got = await fetchCandles(symbol, from, now, gap);
      prices.set(symbol, {
        candles: got.candles.filter((x) => (gap ? x.time < now : x.time + got.barMs <= now)),
        barMs: got.barMs,
      });
    } catch {
      return 0; // try again next time
    }
  }
  if (!prices.size) return 0;
  // Markets with nothing to catch up on are covered by live prices.
  for (const symbol of symbols)
    if (!prices.has(symbol)) prices.set(symbol, { candles: [], barMs: 60_000 });
  const r = watchAccount(s0, prices, checkedTo, now);
  if (load() !== s0) return 0; // something changed meanwhile: next time
  for (const [symbol, p] of prices) {
    const last = p.candles.at(-1);
    if (gaps.includes(symbol)) {
      lastLive.set(symbol, now);
      clearGap(symbol, now);
      gapSince.delete(symbol);
    } else if (last) lastLive.set(symbol, Math.max(lastLive.get(symbol) ?? 0, last.time + p.barMs));
  }
  if (r.state !== s0)
    commit({ ...r.state, closed: [...r.state.closed].sort((a, b) => b.closedAt - a.closedAt) });
  for (const t of r.closed)
    if (t.reason !== "rule-break")
      emit({
        tone: "neutral",
        title: "Closed while Jaguar wasn't watching",
        detail: `${t.reason === "stop-loss" ? "Stop loss" : "Take profit"} hit at ${new Date(t.closedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}, just like a broker would have closed it.`,
        link: { href: `/journal/${t.id}`, label: "See the trade" },
      });
  return r.closed.length + r.filled.length + (r.failed ? 1 : 0);
}

/**
 * Fix trades that closed late before the gap rule above existed: a stop (or
 * target) that price touched while Jaguar was away, but that closed hours
 * later at the price when you came back. Replays the candles and, if the
 * level was really touched earlier, moves the exit to that price and time and
 * corrects the balance. Each trade is checked once. Returns how many changed.
 */
export async function repairLateExits(
  fetchCandles: (
    symbol: string,
    from: number,
    to: number,
  ) => Promise<{ candles: MidCandle[]; barMs: number }>,
): Promise<number> {
  const now = Date.now();
  const suspects = load().closed.filter((t) => {
    if (t.lateChecked || t.imported || t.parts?.some((x) => x.done)) return false;
    if (now - t.closedAt > 30 * 86_400_000) return false;
    const buy = t.side === "buy";
    if (t.reason === "stop-loss") return buy ? t.exit < t.stopLoss : t.exit > t.stopLoss;
    if (t.reason === "take-profit" && t.takeProfit !== undefined)
      return buy ? t.exit > t.takeProfit : t.exit < t.takeProfit;
    return false;
  });
  if (!suspects.length) return 0;
  const fixes = new Map<string, { at: number; price: number } | null>();
  for (const t of suspects) {
    const from = Math.max(t.openedAt, t.levelsAt ?? 0);
    if (t.closedAt - from < GAP_MS) {
      fixes.set(t.id, null);
      continue;
    }
    try {
      const got = await fetchCandles(t.symbol, from, t.closedAt);
      const done = got.candles.filter((c) => c.time + got.barMs <= t.closedAt);
      const e = missedEvents(
        done,
        got.barMs,
        [],
        [{ id: t.id, side: t.side, stopLoss: t.stopLoss, takeProfit: t.takeProfit, from }],
        (mid, at) => brokerQuote(mid, t.symbol, at),
      ).find((x) => x.kind === "exit");
      fixes.set(t.id, e && e.at < t.closedAt - GAP_MS ? { at: e.at, price: e.price } : null);
    } catch {
      // No candles right now: try again next time.
    }
  }
  if (!fixes.size) return 0;
  const s = load();
  let changed = 0;
  let balance = s.balance;
  const closed = s.closed.map((t) => {
    if (!fixes.has(t.id)) return t;
    const fix = fixes.get(t.id);
    if (!fix) return { ...t, lateChecked: true };
    const r = correctedExit(t, fix.price);
    balance += r.pnl - t.pnl;
    changed++;
    emit({
      tone: "neutral",
      title: "A trade was corrected",
      detail: `${marketInfo(t.symbol)?.displayName ?? t.symbol}: your ${t.reason === "stop-loss" ? "stop" : "target"} was touched at ${new Date(fix.at).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })} while Jaguar wasn't watching, but the trade only closed when you came back. It now closes where a broker would have closed it: ${r.pnl >= 0 ? "+" : "−"}$${Math.abs(r.pnl).toFixed(2)} instead of ${t.pnl >= 0 ? "+" : "−"}$${Math.abs(t.pnl).toFixed(2)}.`,
      link: { href: `/journal/${t.id}`, label: "See the trade" },
    });
    return { ...t, exit: fix.price, closedAt: fix.at, pnl: r.pnl, fees: r.fees, lateChecked: true };
  });
  commit({ ...s, balance, closed: closed.sort((a, b) => b.closedAt - a.closedAt) });
  return changed;
}

/** A closed trade's result if it had exited at `price` instead (same fees and swap rules). */
export function correctedExit(t: ClosedTrade, price: number) {
  const gross = unrealizedPnl(t, price);
  const entryFee = sideFee(t.symbol, t.size, t.entry);
  const exitFee = sideFee(t.symbol, t.size, price);
  return { pnl: gross - entryFee - exitFee + (t.swap ?? 0), fees: entryFee + exitFee };
}

/**
 * Trades the server watcher closed (or orders it filled) while Jaguar wasn't
 * open: tell you once, when you come back.
 */
export function announceClosedWhileAway(): number {
  const s = load();
  const fresh = s.closed.filter((t) => t.closedWhileAway && !t.awaySeen);
  if (!fresh.length) return 0;
  for (const t of fresh.slice(0, 3)) {
    const when = new Date(t.closedAt).toLocaleString(undefined, {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    emit({
      tone: t.pnl >= 0 ? "profit" : "loss",
      kind: t.reason === "take-profit" ? "tp" : t.reason === "stop-loss" ? "sl" : "closed",
      title: `Closed while you were away: ${t.pnl >= 0 ? "+" : "−"}$${Math.abs(t.pnl).toFixed(2)}`,
      detail: `${marketInfo(t.symbol)?.displayName ?? t.symbol}: ${t.reason === "take-profit" ? "take profit" : "stop loss"} hit at ${when}. Jaguar's server closed it right on time, like a broker would.`,
      link: { href: `/journal/${t.id}`, label: "See the trade" },
      tradeId: t.id,
    });
  }
  if (fresh.length > 3)
    emit({
      tone: "neutral",
      title: `${fresh.length - 3} more trades closed while you were away`,
      detail: "They're all in your journal.",
      link: { href: "/journal", label: "Open the journal" },
    });
  commit({
    ...s,
    closed: s.closed.map((t) => (t.closedWhileAway && !t.awaySeen ? { ...t, awaySeen: true } : t)),
  });
  return fresh.length;
}

/** "Part 1 taken: +$12.40": the same message for live prices and catch-up. */
function announcePart(symbol: string, index: number, banked: BankedPart, late = false) {
  emit({
    tone: "profit",
    kind: "tp",
    title: `Part ${index + 1} taken: +$${banked.net.toFixed(2)}`,
    detail: `${marketInfo(symbol)?.displayName ?? symbol}: ${Math.round(banked.share * 100)}% closed at ${banked.price.toLocaleString("en-US", { maximumFractionDigits: 5 })}${late ? " while Jaguar wasn't watching" : ""}.${banked.breakeven ? " Stop moved to breakeven." : ""} The rest is still running.`,
  });
}

/** Catch-up: one part reached while Jaguar wasn't watching, banked at its level and time. */
function takePartIn(s: PaperState, id: string, index: number, at: number): PaperState {
  const p = s.positions.find((x) => x.id === id);
  if (!p) return s;
  const banked = bankPart(p, index, at, sideFee);
  if (!banked) return s;
  announcePart(p.symbol, index, banked, true);
  return {
    ...s,
    balance: s.balance + banked.net,
    positions: s.positions.map((x) => (x.id === id ? banked.pos : x)),
  };
}

/**
 * Close the parts of a split take-profit that price has reached (in order).
 * Each part banks its profit now; the trade stays one trade (see closeIn).
 */
function takeParts(
  s: PaperState,
  id: string,
  quote: { bid: number; ask: number },
  at = Date.now(),
): PaperState {
  const p = s.positions.find((x) => x.id === id);
  if (!p?.parts) return s;
  let pos = p;
  let balance = s.balance;
  for (let i = 0; i < pos.parts!.length; i++) {
    const part = pos.parts![i];
    if (part.done || !partHit(pos.side, part.price, quote)) continue;
    const banked = bankPart(pos, i, at, sideFee);
    if (!banked) continue; // the last of it closes at the target
    pos = banked.pos;
    balance += banked.net;
    announcePart(pos.symbol, i, banked);
  }
  if (pos === p) return s;
  return { ...s, balance, positions: s.positions.map((x) => (x.id === id ? pos : x)) };
}

/**
 * Feed a new price for one symbol: fills pending orders that were reached
 * and closes positions whose stop or target was hit.
 */
export function onPrice(symbol: string, mid: number) {
  const now = Date.now();
  // Late or stalled prices (slow connection) aren't the market now: don't trade on them.
  // Still marked slow = just back, and the missed time isn't a gap to replay yet.
  const src = sourceOf(symbol);
  if (sourceSlowNow(src, now) || sourceSlowSince(src) !== undefined) return;
  // Missed prices first: replay the gap from candles, then go live again.
  if (waitingForCatchUp(load(), symbol, now)) return;
  lastLive.set(symbol, now); // prices seen live: catch-up never re-checks them
  settleSwaps(); // cheap when no rollover has passed
  settleApexDeposits();
  const { bid, ask } = brokerQuote(mid, symbol);
  let s = load();
  let changed = false;

  // ---- Pending orders ----
  for (const o of s.pending) {
    if (o.symbol !== symbol) continue;
    // Limit: your price or better. Stop: the market price once triggered (see order-math.ts).
    const fill = pendingFill(o, { bid, ask });
    if (fill === null) continue;
    if (lockReason(s, o.symbol)) continue; // guardrails still apply when a pending order triggers
    s = fillPendingIn(s, o, fill);
    changed = true;
  }

  // ---- Split take-profit: parts that price has reached ----
  for (const p of s.positions) {
    if (p.symbol !== symbol || !p.parts?.length) continue;
    const next = takeParts(s, p.id, { bid, ask });
    if (next !== s) {
      s = next;
      changed = true;
    }
  }

  // ---- Stops and targets ----
  for (const p of s.positions) {
    if (p.symbol !== symbol) continue;
    // Stop: the market price (slips if price jumped past it). Target: the target price.
    const hit = exitFill(p, { bid, ask });
    if (hit) {
      s = closeIn(s, p.id, hit.price, hit.reason);
      changed = true;
    }
  }

  const out = stopOut(s);
  if (out !== s) {
    s = out;
    changed = true;
  }

  if (changed) commit(s);
  else trackChallenge(s); // equity moves with every price: check the floors
}

/**
 * Stop out (STOP_OUT_LEVEL in order-math.ts): when margin level falls below
 * 50%, the biggest losing position is closed at market, then the next, until
 * the level is back above 50%. It stops a paper account going below zero.
 * With the tab closed, the server does the same (stop-out-replay.ts).
 */

function stopOut(s: PaperState): PaperState {
  for (let i = 0; i < 100; i++) {
    const margin = positionMargin(s);
    if (margin <= 0 || (s.balance + openPnlNow(s)) / margin >= STOP_OUT_LEVEL) return s;
    let worst: { id: string; price: number; pnl: number } | undefined;
    for (const p of s.positions) {
      const t = getLiveTick(p.symbol);
      if (!t) continue;
      const pnl = markPnl(p, t.price);
      if (!Number.isFinite(pnl)) continue; // can't be valued yet: not closed on a guess
      if (!worst || pnl < worst.pnl)
        worst = { id: p.id, price: exitPrice(p.side, t.price, p.symbol), pnl };
    }
    if (!worst) return s;
    s = closeIn(s, worst.id, worst.price, "stop-out");
  }
  return s;
}

/** Symbols the engine needs prices for (open positions + pending orders). */
export function watchedSymbols(): string[] {
  const s = load();
  return [...new Set([...s.positions.map((p) => p.symbol), ...s.pending.map((o) => o.symbol)])];
}
