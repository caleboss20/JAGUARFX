/**
 * The referee: does a saved paper account tell the truth? Pure checks the
 * server runs on the cloud copy of an account (app/api/verify), so a record
 * edited by hand in the browser can be told apart from one the engine made.
 *
 * Why it exists: trades, balances and challenge results are worked out in the
 * browser (paper-engine.ts) and saved as sent. Faking your own paper record
 * only fools yourself, but anything other people will trust (leaderboards, a
 * certificate, rewards) must first pass this referee (docs/SECURITY.md S10).
 *
 * Three checks, each "ok", "wrong" or "unchecked" (never guessed):
 *   1. Prices   every checked trade's entry and exits (each part closed early
 *               too) happened inside the real market's range for that minute
 *               (plus a margin for the spread).
 *   2. Results  each trade's result is what its entry, exit and size give.
 *   3. Balance  the balance equals the start plus every result, minus the
 *               fees of trades still open.
 * It can't tell that a trade was added AFTER its move was known (the prices are
 * real): trade-checks.ts covers that, by noting when the server first saw it.
 * Tested in trade-referee.test.ts.
 */
import { positionPnl } from "@/features/trade/order-math";
import { helperOf } from "@/features/market/symbols";
import type { ClosedTrade, PaperState } from "@/features/trade/paper-engine";

/** The engine keeps this many closed trades; past it the oldest drop off, so the balance can't be re-added. */
export const MAX_KEPT_TRADES = 500;
/**
 * How far outside a minute's high and low a fill may be: the engine fills a
 * buy at the ask and a sell at the bid, wider around news. 0.3% is many
 * spreads for every market Jaguar lists, and far too little to fake a win.
 */
export const PRICE_MARGIN = 0.003;
/** Results and balance may differ by rounding: a cent, or 0.01% of the amount. */
const MONEY_CENT = 0.01;
const MONEY_SHARE = 0.0001;

export type CheckResult = "ok" | "wrong" | "unchecked";

/** One minute of real prices for a market. */
export type MinuteRange = { high: number; low: number };

export type TradeVerdict = {
  id: string;
  symbol: string;
  prices: CheckResult;
  result: CheckResult;
  /** Plain words for a "wrong" or "unchecked". */
  note?: string;
};

export type RefereeReport = {
  trades: TradeVerdict[];
  balance: CheckResult;
  balanceNote?: string;
  /** Every check either passed or couldn't be run: nothing was found wrong. */
  clean: boolean;
};

const close = (a: number, b: number) =>
  Math.abs(a - b) <= Math.max(MONEY_CENT, Math.abs(b) * MONEY_SHARE);

/** Was `price` really available in this minute? */
export function insideMinute(price: number, range: MinuteRange): boolean {
  if (!(range.high >= range.low) || !Number.isFinite(price)) return false;
  return price >= range.low * (1 - PRICE_MARGIN) && price <= range.high * (1 + PRICE_MARGIN);
}

/** One time some of a trade was closed: when, at what price, and how much of it. */
export type ExitLeg = { at: number; price: number; size: number };

/** More closed parts than this is damaged data (the app offers a handful). */
const MAX_PARTS = 10;

/**
 * Every exit of a trade, the last one at the end, or null when they can't be
 * read. A trade closed in parts stores only its AVERAGE exit, a price the
 * market may never have traded at in that minute, so the last leg's own
 * price is worked back from the average.
 */
export function exitLegs(t: ClosedTrade): ExitLeg[] | null {
  if (t.parts !== undefined && !Array.isArray(t.parts)) return null;
  const legs = (t.parts ?? []).flatMap((p) =>
    p?.done ? [{ at: p.done.at, price: p.done.price, size: p.done.size }] : [],
  );
  if (!legs.length) return [{ at: t.closedAt, price: t.exit, size: t.size }];
  if (legs.length > MAX_PARTS) return null;
  if (legs.some((l) => ![l.at, l.price, l.size].every(Number.isFinite) || l.size <= 0)) return null;
  const last = t.size - legs.reduce((a, l) => a + l.size, 0);
  if (!(last > 0)) return null;
  const price = (t.exit * t.size - legs.reduce((a, l) => a + l.price * l.size, 0)) / last;
  return [...legs, { at: t.closedAt, price, size: last }];
}

/**
 * Is the trade's result what its prices and size give? Cross pairs (whose
 * dollar value needs a past helper rate) are left unchecked rather than guessed.
 */
export function checkResult(t: ClosedTrade): { result: CheckResult; note?: string } {
  if (t.imported) return { result: "unchecked", note: "imported from another platform" };
  if (helperOf(t.symbol)) return { result: "unchecked", note: "cross pair" };
  if (!(t.fees >= 0)) return { result: "wrong", note: "negative fees" };
  // Overnight fees only ever cost money in Jaguar (paper-account.ts swapPerNight).
  if (!((t.swap ?? 0) <= 0)) return { result: "wrong", note: "an overnight fee that pays you" };
  const legs = exitLegs(t);
  if (!legs) return { result: "unchecked", note: "its parts can't be read" };
  const gross = legs.reduce((a, l) => a + positionPnl({ ...t, size: l.size }, l.price), 0);
  const expected = gross - t.fees + (t.swap ?? 0);
  if (!Number.isFinite(expected)) return { result: "unchecked", note: "no rate for this market" };
  return close(t.pnl, expected)
    ? { result: "ok" }
    : { result: "wrong", note: "the result doesn't match the entry, exit and size" };
}

/**
 * Does the balance add up? Needs every trade the account ever made, so it
 * can't be checked once the oldest have dropped off, or for imported history.
 * `openFee` is the fee each open trade paid when it opened (stateFee).
 */
export function checkBalance(
  s: PaperState,
  openFee: (p: PaperState["positions"][number]) => number,
): { balance: CheckResult; note?: string } {
  if (s.closed.length >= MAX_KEPT_TRADES)
    return { balance: "unchecked", note: "too many trades to add up" };
  if (s.closed.some((t) => t.imported)) return { balance: "unchecked", note: "imported history" };
  const closedSum = s.closed.reduce((a, t) => a + t.pnl, 0);
  // Open trades: their opening fee is already paid; parts closed early are already banked.
  const openSum = s.positions.reduce((a, p) => {
    const banked = (p.parts ?? []).reduce((x, part) => x + (part.done?.pnl ?? 0), 0);
    return a - openFee(p) + banked;
  }, 0);
  const expected = s.startingBalance + closedSum + openSum;
  if (!Number.isFinite(expected)) return { balance: "unchecked", note: "a result is unreadable" };
  return close(s.balance, expected)
    ? { balance: "ok" }
    : {
        balance: "wrong",
        note: `the balance is ${(s.balance - expected).toFixed(2)} away from what the trades add up to`,
      };
}

/** The real prices of a trade's minutes: its entry, then each exit leg in order. */
export type TradeMinutes = { entry?: MinuteRange; exits: (MinuteRange | undefined)[] };

/** Prices and result of one closed trade. Missing minutes: unchecked, never guessed. */
export function checkTrade(t: ClosedTrade, m: TradeMinutes | undefined): TradeVerdict {
  const r = checkResult(t);
  const legs = exitLegs(t);
  let prices: CheckResult = "unchecked";
  let note = r.note;
  if (legs && m?.entry && m.exits.length === legs.length && m.exits.every(Boolean)) {
    const ok =
      insideMinute(t.entry, m.entry) && legs.every((l, i) => insideMinute(l.price, m.exits[i]!));
    prices = ok ? "ok" : "wrong";
    if (!ok) note = "the market never traded at this entry or exit in that minute";
  } else if (!note) note = "no minute prices kept that far back";
  return { id: t.id, symbol: t.symbol, prices, result: r.result, note };
}

/**
 * Put the checks together. `minutes` holds the real price range for each
 * trade's entry and exit minutes (missing = no prices that old, so unchecked).
 */
export function refereeReport(
  s: PaperState,
  trades: ClosedTrade[],
  minutes: Map<string, TradeMinutes>,
  openFee: (p: PaperState["positions"][number]) => number,
): RefereeReport {
  const verdicts = trades.map((t) => checkTrade(t, minutes.get(t.id)));
  const b = checkBalance(s, openFee);
  return {
    trades: verdicts,
    balance: b.balance,
    balanceNote: b.note,
    clean:
      b.balance !== "wrong" && verdicts.every((v) => v.prices !== "wrong" && v.result !== "wrong"),
  };
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/**
 * A saved account (outside data: it comes from the cloud copy, which its
 * owner could have edited) read for the referee. Only trades whose numbers
 * the checks need are kept; anything else damaged is left out, and a record
 * with no readable balance is refused (null) rather than checked as zero.
 */
export function readAccountForReferee(raw: string): PaperState | null {
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(saved) || !isNum(saved.balance) || !isNum(saved.startingBalance)) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter(isObj) : []);
  const closed = list(saved.closed).filter(
    (t) =>
      typeof t.id === "string" &&
      typeof t.symbol === "string" &&
      (t.side === "buy" || t.side === "sell") &&
      [t.size, t.entry, t.exit, t.pnl, t.openedAt, t.closedAt].every(isNum),
  ) as unknown as ClosedTrade[];
  const positions = list(saved.positions).filter(
    (p) => typeof p.symbol === "string" && [p.size, p.entry].every(isNum),
  ) as unknown as PaperState["positions"];
  return {
    startingBalance: saved.startingBalance,
    balance: saved.balance,
    positions,
    pending: [],
    closed: closed.map((t) => ({ ...t, fees: isNum(t.fees) ? t.fees : NaN })),
    challenge: isObj(saved.challenge)
      ? (saved.challenge as unknown as PaperState["challenge"])
      : undefined,
  };
}
