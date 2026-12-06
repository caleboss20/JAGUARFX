/**
 * Prop-firm challenges: the rules, copied from each firm's official pages
 * (dated), and the pure maths that checks an account against them.
 *
 * Founder's rule: a challenge in Jaguar works exactly like the real one. If
 * the firm doesn't do something, Jaguar doesn't either (no extra warnings,
 * no practice modes). Everything here is plain functions with no storage,
 * so it's easy to test against the firm's own examples.
 *
 * Equity Edge (equityedge.io/trading-rules/trading-rules-and-guidelines and
 * equityedge.io/funded), checked on 5 Dec 2026:
 *   - The trading day ends at 22:00 London time.
 *   - Daily loss: equity (open trades count) may not fall below the higher
 *     of balance or equity at the start of the day, minus X% of the starting
 *     balance.
 *   - Max loss: static (starting balance minus X%) for 2-Step; trailing for
 *     1-Step (the highest balance or equity reached, minus X% of the starting
 *     balance; it only ever rises).
 *   - Profit target: reached on the balance, with every trade closed.
 *   - Minimum trading days: a day counts when at least one trade is opened.
 *   - No time limit. Hedging, martingale, robots and copy trading are banned.
 *   - Commission: $3 per round lot on every market except indices
 *     (equityedge.io/general/commission-fees, checked 5 Dec 2026).
 *
 * FTMO (ftmo.com/en/trading-objectives, /en/2-step-challenge, /en/symbols and
 * /en/faq/can-i-trade-news), checked on 5 Dec 2026:
 *   - The trading day runs 00:00 to 23:59:59 Prague time (CE(S)T).
 *   - Daily loss: equity may not fall below the BALANCE at 00:00 Prague
 *     minus X% of the initial capital (day 1: the initial capital).
 *   - Max loss: 2-Step static (initial capital minus 10%). 1-Step trails at
 *     end of day: the highest balance at 00:00 of any earlier day (or the
 *     initial capital, if higher) minus 10%. It only rises.
 *   - Profit target on the balance with all positions closed.
 *   - Minimum trading days: 4 on each 2-Step phase; none on 1-Step.
 *   - 1-Step Consistency (orders from 12 Oct 2026): the best day's closed
 *     profit may be at most 50% of the total profit. Not a breach: you keep
 *     trading until it's met.
 *   - News: free during the challenge; on the funded Standard account no
 *     order may execute 2 minutes before or after selected news.
 *   - Leverage (Standard): forex 1:100, gold 1:50, crypto 1:3.33.
 *   - Commission: forex $5 per lot; gold 0.0014% and crypto 0.065% of the
 *     trade's value (Jaguar reads both as per round trip, like the $5).
 *   - Fees in euros. The 2-Step fee is refunded with the first reward; the
 *     1-Step fee isn't.
 */
import { isForex, valueUsd } from "@/features/market/symbols";

export type FirmId = "equity-edge" | "ftmo";
export type ChallengeStyle = "legacy" | "swift" | "flagship" | "standard";
/** Jaguar's market groups, for firms that price them differently. */
export type MarketGroup = "forex" | "gold" | "crypto";

export type ChallengePreset = {
  id: string;
  firm: FirmId;
  firmName: string;
  /** e.g. "2-Step Legacy" */
  name: string;
  style: ChallengeStyle;
  /** 0 = no challenge: funded the moment you buy (FTMO Instant). */
  steps: 0 | 1 | 2;
  /** Profit target per phase, % of the starting balance. */
  targets: number[];
  /** Max daily loss, % of the starting balance. */
  dailyLossPct: number;
  /** Max loss, % of the starting balance. */
  maxLossPct: number;
  maxLossType: "static" | "trailing";
  /** Minimum trading days in each phase. */
  minDays: number;
  /** Highest leverage the firm gives (1:x). */
  leverage: number;
  /** No opening or closing trades this many minutes before AND after a big news event (0 = none). */
  newsMinutesEachSide: number;
  /** Commission per round lot (open and close together), in dollars. Indices are free at Equity Edge; Jaguar has none. */
  commissionPerLot: number;
  /** Markets charged a % of the trade's value per round trip instead (FTMO gold and crypto). */
  commissionPct?: Partial<Record<MarketGroup, number>>;
  /** Leverage per market group, where the firm differs from `leverage`. */
  leverageByGroup?: Partial<Record<MarketGroup, number>>;
  /** One-time fee per account size, as on the firm's page (in feeCurrency). */
  fees: Record<number, number>;
  /** Currency of the fee: Equity Edge dollars, FTMO euros. */
  feeCurrency?: "USD" | "EUR";
  /** The fee comes back with the first reward (FTMO 2-Step). */
  feeRefunded?: boolean;
  /**
   * Hours added to London time so the firm's day starts at midnight:
   * 2 = 22:00 London (Equity Edge), 1 = 00:00 Prague (FTMO).
   */
  dayShiftHours?: number;
  /** The daily limit's base: higher of balance or equity (Equity Edge), or the balance (FTMO). */
  dayBaseFrom?: "higher" | "balance";
  /**
   * Trailing max loss follows every high (Equity Edge), the balance at each
   * day's end (FTMO 1-Step), or each new closed-balance high (FTMO Instant).
   */
  trailFrom?: "peak" | "day-end-balance" | "closed-balance";
  /** Best day may be at most this % of total profit to pass (FTMO 1-Step). */
  consistencyPct?: number;
  /** News window on the funded account, when it differs from the challenge (FTMO: 2). */
  newsMinutesFunded?: number;
  /** Your share of the profit once funded, as the firm advertises it. */
  rewardSplit?: string;
  /** When the rules were copied from the firm's official pages. */
  checked: string;
  source: string;
};

const EE_SOURCE = "equityedge.io (trading rules and pricing pages)";
const EE_CHECKED = "5 Dec 2026";

/** Equity Edge's six challenges (Instant has no challenge, so it isn't here). */
export const PRESETS: ChallengePreset[] = [
  {
    id: "ee-1-legacy",
    firm: "equity-edge",
    firmName: "Equity Edge",
    name: "1-Step Legacy",
    style: "legacy",
    steps: 1,
    targets: [10],
    dailyLossPct: 4,
    maxLossPct: 6,
    maxLossType: "trailing",
    minDays: 2,
    leverage: 40,
    newsMinutesEachSide: 2,
    commissionPerLot: 3,
    fees: { 2500: 24, 5000: 29, 10000: 54, 25000: 128, 50000: 278, 100000: 526 },
    rewardSplit: "90%",
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
  {
    id: "ee-1-swift",
    firm: "equity-edge",
    firmName: "Equity Edge",
    name: "1-Step Swift",
    style: "swift",
    steps: 1,
    targets: [8],
    dailyLossPct: 3,
    maxLossPct: 5,
    maxLossType: "trailing",
    minDays: 2,
    leverage: 30,
    newsMinutesEachSide: 2,
    commissionPerLot: 3,
    fees: { 2500: 15, 5000: 19, 10000: 42, 25000: 117, 50000: 257, 100000: 407 },
    rewardSplit: "90%",
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
  {
    id: "ee-1-flagship",
    firm: "equity-edge",
    firmName: "Equity Edge",
    name: "1-Step Flagship",
    style: "flagship",
    steps: 1,
    targets: [10],
    dailyLossPct: 4,
    maxLossPct: 6,
    maxLossType: "trailing",
    minDays: 2,
    leverage: 50,
    newsMinutesEachSide: 0,
    commissionPerLot: 3,
    fees: { 2500: 35, 5000: 55, 10000: 98, 25000: 198, 50000: 315, 100000: 550, 200000: 1099 },
    rewardSplit: "90%",
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
  {
    id: "ee-2-legacy",
    firm: "equity-edge",
    firmName: "Equity Edge",
    name: "2-Step Legacy",
    style: "legacy",
    steps: 2,
    targets: [10, 5],
    dailyLossPct: 5,
    maxLossPct: 10,
    maxLossType: "static",
    minDays: 2,
    leverage: 40,
    newsMinutesEachSide: 2,
    commissionPerLot: 3,
    fees: { 2500: 25, 5000: 32, 10000: 59, 25000: 153, 50000: 296, 100000: 549 },
    rewardSplit: "90%",
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
  {
    id: "ee-2-swift",
    firm: "equity-edge",
    firmName: "Equity Edge",
    name: "2-Step Swift",
    style: "swift",
    steps: 2,
    targets: [8, 5],
    dailyLossPct: 4,
    maxLossPct: 8,
    maxLossType: "static",
    minDays: 2,
    leverage: 30,
    newsMinutesEachSide: 2,
    commissionPerLot: 3,
    fees: { 2500: 18, 5000: 22, 10000: 46, 25000: 142, 50000: 274, 100000: 472 },
    rewardSplit: "90%",
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
  {
    id: "ee-2-flagship",
    firm: "equity-edge",
    firmName: "Equity Edge",
    name: "2-Step Flagship",
    style: "flagship",
    steps: 2,
    targets: [8, 5],
    dailyLossPct: 4,
    maxLossPct: 10,
    maxLossType: "static",
    minDays: 3,
    leverage: 100,
    newsMinutesEachSide: 0,
    commissionPerLot: 3,
    fees: { 2500: 40, 5000: 60, 10000: 105, 25000: 205, 50000: 325, 100000: 565, 200000: 1125 },
    rewardSplit: "90%",
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
];

const FTMO_SOURCE = "ftmo.com (trading objectives, challenge, symbols and news pages)";
const FTMO_CHECKED = "5 Dec 2026";
const FTMO = {
  firm: "ftmo" as const,
  firmName: "FTMO",
  style: "standard" as const,
  leverage: 100,
  leverageByGroup: { forex: 100, gold: 50, crypto: 3.33 },
  newsMinutesEachSide: 0,
  newsMinutesFunded: 2,
  commissionPerLot: 5,
  commissionPct: { gold: 0.0014, crypto: 0.065 },
  feeCurrency: "EUR" as const,
  dayShiftHours: 1,
  dayBaseFrom: "balance" as const,
  trailFrom: "day-end-balance" as const,
  checked: FTMO_CHECKED,
  source: FTMO_SOURCE,
};

/** FTMO's two challenges (Standard account; Instant has no challenge). */
PRESETS.push(
  {
    ...FTMO,
    id: "ftmo-2",
    name: "2-Step",
    steps: 2,
    targets: [10, 5],
    dailyLossPct: 5,
    maxLossPct: 10,
    maxLossType: "static",
    minDays: 4,
    fees: { 10000: 89, 25000: 250, 50000: 345, 100000: 540, 200000: 1080 },
    feeRefunded: true,
    rewardSplit: "80%, up to 90%",
  },
  {
    ...FTMO,
    id: "ftmo-1",
    name: "1-Step",
    steps: 1,
    targets: [10],
    dailyLossPct: 3,
    maxLossPct: 10,
    maxLossType: "trailing",
    minDays: 0,
    consistencyPct: 50,
    fees: { 10000: 79, 25000: 199, 50000: 319, 100000: 499, 200000: 999 },
    rewardSplit: "90%",
  },
  {
    ...FTMO,
    id: "ftmo-instant",
    name: "Instant",
    steps: 0,
    targets: [],
    dailyLossPct: 3,
    maxLossPct: 10,
    maxLossType: "trailing",
    trailFrom: "closed-balance",
    minDays: 0,
    consistencyPct: 30,
    fees: { 5000: 169, 10000: 339, 25000: 749, 50000: 1499, 100000: 2999 },
    rewardSplit: "90%",
  },
);

export const presetById = (id: string) => PRESETS.find((p) => p.id === id);
export const firmsOf = () => [...new Set(PRESETS.map((p) => p.firm))];

/** forex, gold (XAU) or crypto. */
export function marketGroup(symbol: string): MarketGroup {
  if (symbol.startsWith("XAU") || symbol.startsWith("PAXG")) return "gold";
  return isForex(symbol) ? "forex" : "crypto";
}

/** The firm's leverage on this market. */
export function leverageFor(p: ChallengePreset, symbol?: string): number {
  return (symbol && p.leverageByGroup?.[marketGroup(symbol)]) || p.leverage;
}

/** "1:100" or "1:100 forex, 1:50 gold, 1:3.33 crypto". */
export function leverageText(p: ChallengePreset): string {
  const g = p.leverageByGroup;
  if (!g) return `1:${p.leverage}`;
  return (Object.entries(g) as [MarketGroup, number][]).map(([k, v]) => `1:${v} ${k}`).join(", ");
}

/** "$3 a lot" or "$5 a lot forex, 0.0014% gold, 0.065% crypto". */
export function commissionText(p: ChallengePreset): string {
  const pct = p.commissionPct;
  if (!pct) return `$${p.commissionPerLot} a lot`;
  return [
    `$${p.commissionPerLot} a lot forex`,
    ...(Object.entries(pct) as [MarketGroup, number][]).map(([k, v]) => `${v}% ${k}`),
  ].join(", ");
}

/** "$59" or "€89". */
export function feeText(p: ChallengePreset, size: number): string {
  const fee = p.fees[size] ?? 0;
  const n = fee.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return p.feeCurrency === "EUR" ? `€${n}` : `$${n}`;
}
export const sizesFor = (p: ChallengePreset) =>
  Object.keys(p.fees)
    .map(Number)
    .sort((a, b) => a - b);

// ---------------------------------------------------------------------------
// The firm's day: it ends at 22:00 London time
// ---------------------------------------------------------------------------

const HOUR = 3_600_000;

/** London's offset from UTC in hours: 1 in British Summer Time, else 0. */
export function londonOffsetHours(now: number): number {
  const y = new Date(now).getUTCFullYear();
  // BST: from the last Sunday of March to the last Sunday of October, at 01:00 UTC.
  const lastSunday = (month: number) => {
    const last = new Date(Date.UTC(y, month + 1, 0)); // last day of the month
    return Date.UTC(y, month, last.getUTCDate() - last.getUTCDay(), 1);
  };
  return now >= lastSunday(2) && now < lastSunday(9) ? 1 : 0;
}

type DayRule = Pick<ChallengePreset, "dayShiftHours"> | undefined;
const shiftOf = (p: DayRule) => p?.dayShiftHours ?? 2;

/**
 * Shifted London clock, so the firm's day starts at midnight on it: Equity
 * Edge (22:00 London) adds 2 hours, FTMO (00:00 Prague, always London + 1)
 * adds 1. Europe changes its clocks at the same moment as the UK.
 */
const firmClock = (now: number, p?: DayRule) =>
  new Date(now + (londonOffsetHours(now) + shiftOf(p)) * HOUR);

/** The firm's trading day this moment belongs to, e.g. "2026-12-05". */
export function firmDay(now: number, p?: DayRule): string {
  return firmClock(now, p).toISOString().slice(0, 10);
}

/** When the current firm day ends (22:00 London, or 00:00 Prague for FTMO), in ms. */
export function nextReset(now: number, p?: DayRule): number {
  const c = firmClock(now, p);
  const midnight = Date.UTC(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate() + 1);
  const shift = shiftOf(p);
  // Back from the shifted clock to real time (offset taken at that moment).
  return midnight - (londonOffsetHours(midnight - shift * HOUR) + shift) * HOUR;
}

/** "22:00 London" or "00:00 Prague": when the firm's day resets. */
export function resetText(p?: DayRule): string {
  return shiftOf(p) === 1 ? "00:00 Prague time" : "22:00 London time";
}

/** Days with at least one trade opened (the firm's days). */
export function tradingDays(openTimes: number[], p?: DayRule): number {
  return new Set(openTimes.map((t) => firmDay(t, p))).size;
}

/**
 * FTMO's Consistency: the best day's closed profit as a % of the total
 * profit (closed trades, by the firm's day). Met when total profit is above
 * zero and the best day is at most `pct` of it.
 */
export function consistency(
  closed: { closedAt: number; pnl: number }[],
  p?: DayRule,
): { bestDay: number; total: number; share: number } {
  const byDay = new Map<string, number>();
  for (const t of closed) {
    const k = firmDay(t.closedAt, p);
    byDay.set(k, (byDay.get(k) ?? 0) + t.pnl);
  }
  const total = [...byDay.values()].reduce((a, b) => a + b, 0);
  const bestDay = Math.max(0, ...byDay.values());
  return { bestDay, total, share: total > 0 ? (bestDay / total) * 100 : 0 };
}

// ---------------------------------------------------------------------------
// Checking an account against the rules
// ---------------------------------------------------------------------------

export type GoalStatus = "in-progress" | "passed" | "failed";

export type Goal = {
  id: "target" | "days" | "daily" | "max" | "consistency";
  label: string;
  status: GoalStatus;
  /** Plain numbers for the card: e.g. "$412 left" or "$650 / $1,000". */
  used: number;
  limit: number;
};

export type ChallengeCheck = {
  goals: Goal[];
  /** The rule just broken (the challenge fails). */
  broken?: { rule: "daily" | "max"; floor: number; equity: number };
  /** Every goal passed (target reached with all trades closed, enough days). */
  passed: boolean;
  /** Equity may not go below these. */
  dailyFloor: number;
  maxFloor: number;
  /** Room left before each floor. */
  dailyLeft: number;
  maxLeft: number;
  /** Balance needed to reach the target (undefined once funded). */
  targetBalance?: number;
  days: number;
};

export type ChallengeInput = {
  preset: ChallengePreset;
  /** 1 or 2 = evaluation phase, 0 = funded (no target, no minimum days). */
  phase: number;
  startingBalance: number;
  balance: number;
  /** Balance plus open profit or loss (swap included). */
  equity: number;
  openTrades: number;
  /** Higher of balance or equity at the start of today's firm day. */
  dayBase: number;
  /** Highest balance or equity reached (for a trailing max loss). */
  high: number;
  /** When each trade was opened (closed and open). */
  openTimes: number[];
  /** Closed trades (for the Consistency rule). */
  closed?: { closedAt: number; pnl: number }[];
};

const cents = (n: number) => Math.round(n * 100) / 100;

export function dailyFloor(i: Pick<ChallengeInput, "preset" | "startingBalance" | "dayBase">) {
  return cents(i.dayBase - (i.preset.dailyLossPct / 100) * i.startingBalance);
}

export function maxFloor(i: Pick<ChallengeInput, "preset" | "startingBalance" | "high">) {
  const loss = (i.preset.maxLossPct / 100) * i.startingBalance;
  const from =
    i.preset.maxLossType === "trailing" ? Math.max(i.startingBalance, i.high) : i.startingBalance;
  return cents(from - loss);
}

export function checkChallenge(i: ChallengeInput): ChallengeCheck {
  const dFloor = dailyFloor(i);
  const mFloor = maxFloor(i);
  const dailyAmount = (i.preset.dailyLossPct / 100) * i.startingBalance;
  const maxAmount = (i.preset.maxLossPct / 100) * i.startingBalance;
  const dailyLeft = Math.max(0, i.equity - dFloor);
  const maxLeft = Math.max(0, i.equity - mFloor);
  // Touching the floor breaks the rule (equity at or below it).
  const brokeDaily = i.equity <= dFloor + 1e-9;
  const brokeMax = i.equity <= mFloor + 1e-9;
  const broken = brokeMax
    ? { rule: "max" as const, floor: mFloor, equity: i.equity }
    : brokeDaily
      ? { rule: "daily" as const, floor: dFloor, equity: i.equity }
      : undefined;

  const days = tradingDays(i.openTimes, i.preset);
  const funded = i.phase === 0;
  const targetPct = funded ? undefined : i.preset.targets[i.phase - 1];
  const targetBalance =
    targetPct === undefined ? undefined : cents(i.startingBalance * (1 + targetPct / 100));
  const profit = i.balance - i.startingBalance;
  const targetAmount = targetBalance === undefined ? 0 : targetBalance - i.startingBalance;
  const targetHit =
    targetBalance !== undefined && i.balance >= targetBalance - 1e-9 && i.openTrades === 0;
  const daysDone = funded || days >= i.preset.minDays;

  const goals: Goal[] = [];
  if (!funded)
    goals.push({
      id: "target",
      label: "Profit target",
      status: targetHit ? "passed" : "in-progress",
      used: Math.max(0, profit),
      limit: targetAmount,
    });
  if (!funded && i.preset.minDays > 0)
    goals.push({
      id: "days",
      label: "Minimum trading days",
      status: daysDone ? "passed" : "in-progress",
      used: days,
      limit: i.preset.minDays,
    });
  const cons = i.preset.consistencyPct;
  const consOk = (() => {
    // FTMO Instant has no challenge: consistency is what you need to withdraw a reward.
    if (!cons || (funded && i.preset.steps !== 0)) return true;
    const c = consistency(i.closed ?? [], i.preset);
    goals.push({
      id: "consistency",
      label: funded ? "Consistency (to withdraw)" : "Consistency",
      status: c.total > 0 && c.share <= cons + 1e-9 ? "passed" : "in-progress",
      used: Math.round(c.share * 10) / 10,
      limit: cons,
    });
    return c.total > 0 && c.share <= cons + 1e-9;
  })();
  goals.push({
    id: "daily",
    label: "Max daily loss",
    status: broken?.rule === "daily" ? "failed" : "in-progress",
    used: Math.min(dailyAmount, dailyAmount - dailyLeft),
    limit: dailyAmount,
  });
  goals.push({
    id: "max",
    label: "Max loss",
    status: broken?.rule === "max" ? "failed" : "in-progress",
    used: Math.min(maxAmount, maxAmount - maxLeft),
    limit: maxAmount,
  });

  const passed = !broken && !funded && targetHit && daysDone && consOk;
  if (passed) for (const g of goals) if (g.id === "daily" || g.id === "max") g.status = "passed";

  return {
    goals,
    broken,
    passed,
    dailyFloor: dFloor,
    maxFloor: mFloor,
    dailyLeft,
    maxLeft,
    targetBalance,
    days,
  };
}

/** Start-of-day base and high-water mark, carried forward as prices move. */
export function rollDay(
  prev: { dayKey?: string; dayBase?: number; high?: number },
  now: number,
  balance: number,
  equity: number,
  startingBalance: number,
  p?: Pick<ChallengePreset, "dayShiftHours" | "dayBaseFrom" | "trailFrom">,
): { dayKey: string; dayBase: number; high: number } {
  const key = firmDay(now, p);
  const top = Math.max(balance, equity);
  const newDay = prev.dayKey !== undefined && prev.dayKey !== key;
  const dayBase =
    prev.dayKey === key && prev.dayBase !== undefined
      ? prev.dayBase
      : prev.dayKey === undefined
        ? startingBalance // day 1: the starting balance
        : p?.dayBaseFrom === "balance"
          ? balance
          : top;
  const was = prev.high ?? startingBalance;
  // FTMO trails the balance at each day's end; Equity Edge every high.
  const high =
    p?.trailFrom === "day-end-balance"
      ? newDay
        ? Math.max(was, balance)
        : was
      : p?.trailFrom === "closed-balance"
        ? Math.max(was, balance) // FTMO Instant: closed trades only
        : Math.max(was, top);
  return { dayKey: key, dayBase, high };
}

/** Big news within `minutes` either side of now? (Firm news window.) */
export function inNewsWindow(eventTimes: number[], now: number, minutes: number): boolean {
  if (minutes <= 0) return false;
  const w = minutes * 60_000;
  return eventTimes.some((t) => now >= t - w && now <= t + w);
}

export const money = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/**
 * Commission for one side of a trade (half the round trip), in dollars:
 * per lot, or a % of the trade's value where the firm charges that.
 */
export function commissionPerSide(
  preset: ChallengePreset | undefined,
  symbol: string,
  lots: number,
  value: number,
): number {
  if (!preset) return 0;
  const pct = preset.commissionPct?.[marketGroup(symbol)];
  if (pct !== undefined) return (Math.abs(value) * pct) / 100 / 2;
  return (Math.abs(lots) * preset.commissionPerLot) / 2;
}

/** Round-trip commission of a trade (for the order ticket's cost). */
export function commissionRound(
  preset: ChallengePreset | undefined,
  symbol: string,
  size: number,
  price: number,
  lotUnits: number,
): number {
  return 2 * commissionPerSide(preset, symbol, size / lotUnits, valueUsd(symbol, size, price));
}

// ---------------------------------------------------------------------------
// Rewards on a funded account
// ---------------------------------------------------------------------------

/** Both firms pay a reward every 14 days (Equity Edge and FTMO, checked 5 Dec 2026). */
export const REWARD_EVERY_DAYS = 14;

/** One reward taken on a funded account. */
export type Reward = {
  at: number;
  /** Profit withdrawn (balance above the start). */
  profit: number;
  /** Your share in %, and what it came to. */
  share: number;
  you: number;
  /** The challenge fee paid back with this reward (FTMO 2-Step, first reward), in the fee's text. */
  feeBack?: string;
};

/** Your share in % from the preset's text ("80%, up to 90%" → 80). */
export const sharePct = (p: ChallengePreset) => Number.parseInt(p.rewardSplit ?? "80", 10) || 80;

export type RewardStatus = {
  profit: number;
  you: number;
  firm: number;
  share: number;
  /** When a reward can next be asked for. */
  availableAt: number;
  /** Plain reasons it can't be asked for yet; empty = ready. */
  waiting: string[];
  ready: boolean;
};

/**
 * Can a reward be asked for now? Like at the firm: 14 days after the funded
 * account began (or the last reward), profit above the start, every trade
 * closed, and the Consistency rule met where the firm has one.
 */
export function rewardStatus(i: {
  preset: ChallengePreset;
  startingBalance: number;
  balance: number;
  openTrades: number;
  /** When the funded account began, and the last reward if any. */
  since: number;
  lastRewardAt?: number;
  /** Closed trades since the last reward (for Consistency). */
  closed: { closedAt: number; pnl: number }[];
  now?: number;
}): RewardStatus {
  const now = i.now ?? Date.now();
  const profit = cents(Math.max(0, i.balance - i.startingBalance));
  const share = sharePct(i.preset);
  const you = cents((profit * share) / 100);
  const availableAt = (i.lastRewardAt ?? i.since) + REWARD_EVERY_DAYS * 86_400_000;
  const waiting: string[] = [];
  if (now < availableAt) {
    const days = Math.ceil((availableAt - now) / 86_400_000);
    waiting.push(
      `${days} more ${days === 1 ? "day" : "days"} (rewards come every ${REWARD_EVERY_DAYS} days)`,
    );
  }
  if (profit <= 0) waiting.push("profit above your starting balance");
  if (i.openTrades > 0) waiting.push("every trade closed");
  if (i.preset.consistencyPct) {
    const c = consistency(i.closed, i.preset);
    if (!(c.total > 0 && c.share <= i.preset.consistencyPct + 1e-9))
      waiting.push(
        `no single day above ${i.preset.consistencyPct}% of your profit (best day now ${Math.round(c.share)}%)`,
      );
  }
  return {
    profit,
    you,
    firm: cents(profit - you),
    share,
    availableAt,
    waiting,
    ready: waiting.length === 0,
  };
}
