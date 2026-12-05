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
 */

export type FirmId = "equity-edge";
export type ChallengeStyle = "legacy" | "swift" | "flagship";

export type ChallengePreset = {
  id: string;
  firm: FirmId;
  firmName: string;
  /** e.g. "2-Step Legacy" */
  name: string;
  style: ChallengeStyle;
  steps: 1 | 2;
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
  /** One-time fee per account size, as on the firm's page (dollars). */
  fees: Record<number, number>;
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
    checked: EE_CHECKED,
    source: EE_SOURCE,
  },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id);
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

/** Shifted London clock: the firm's day starts at 22:00 London, so add 2 hours. */
const firmClock = (now: number) => new Date(now + (londonOffsetHours(now) + 2) * HOUR);

/** The firm's trading day this moment belongs to, e.g. "2026-12-05". */
export function firmDay(now: number): string {
  return firmClock(now).toISOString().slice(0, 10);
}

/** When the current firm day ends (the next 22:00 London), in ms. */
export function nextReset(now: number): number {
  const c = firmClock(now);
  const midnight = Date.UTC(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate() + 1);
  // Back from the shifted clock to real time (offset taken at that moment).
  return midnight - (londonOffsetHours(midnight - 2 * HOUR) + 2) * HOUR;
}

/** Days with at least one trade opened (the firm's days). */
export function tradingDays(openTimes: number[]): number {
  return new Set(openTimes.map(firmDay)).size;
}

// ---------------------------------------------------------------------------
// Checking an account against the rules
// ---------------------------------------------------------------------------

export type GoalStatus = "in-progress" | "passed" | "failed";

export type Goal = {
  id: "target" | "days" | "daily" | "max";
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

  const days = tradingDays(i.openTimes);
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
  if (!funded)
    goals.push({
      id: "days",
      label: "Minimum trading days",
      status: daysDone ? "passed" : "in-progress",
      used: days,
      limit: i.preset.minDays,
    });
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

  const passed = !broken && !funded && targetHit && daysDone;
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
): { dayKey: string; dayBase: number; high: number } {
  const key = firmDay(now);
  const top = Math.max(balance, equity);
  const dayBase =
    prev.dayKey === key && prev.dayBase !== undefined
      ? prev.dayBase
      : prev.dayKey === undefined
        ? startingBalance // day 1: the starting balance
        : top;
  return { dayKey: key, dayBase, high: Math.max(prev.high ?? startingBalance, top) };
}

/** Big news within `minutes` either side of now? (Firm news window.) */
export function inNewsWindow(eventTimes: number[], now: number, minutes: number): boolean {
  if (minutes <= 0) return false;
  const w = minutes * 60_000;
  return eventTimes.some((t) => now >= t - w && now <= t + w);
}

export const money = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Commission for one side of a trade (half the round-lot price), in dollars. */
export function commissionPerSide(preset: ChallengePreset | undefined, lots: number): number {
  return preset ? (Math.abs(lots) * preset.commissionPerLot) / 2 : 0;
}
