/**
 * The minute watcher's brain (runs on Jaguar's server, see /api/watch).
 *
 * For one paper account saved in the cloud, replay the candles since it was
 * last checked and apply what a broker would have done: pending orders fill,
 * stops and targets close, at the price and minute price really got there.
 * The same rules as the app (catch-up.ts), the same money maths as the
 * engine's closeIn / fillPendingIn. Pure: tested in server-watch.test.ts.
 *
 * Trades closed here carry `closedWhileAway`, so the app can tell you about
 * them when you come back. Stop out runs here too (stop-out-replay.ts): a
 * trade without a stop can't take the account below zero while you're away.
 */
import { catchParts, missedEvents, type MidCandle } from "./catch-up";
import { fillsHeld } from "./fill-hold";
import { safetyHoldsFill } from "@/features/challenge/safety-stop";
import { bankPart } from "./take-part";
import { FEE_RATE_PER_SIDE, positionPnl, riskAtStopUsd, STOP_OUT_LEVEL } from "./order-math";
import { findStopOut } from "./stop-out-replay";
import { brokerQuote, exitPrice } from "./paper-account";
import {
  helperOf,
  lotUnitsOf,
  valueUsd,
  withRates,
  type RateSource,
} from "@/features/market/symbols";
import { ratesAt } from "./cross-rates";
import { commissionPerSide, presetById } from "@/features/challenge/rules";
import { findBreach, type ReplayTrade } from "@/features/challenge/replay";
import type { ClosedTrade, PaperState, Position } from "./paper-engine";

/** An open Jaguar tab says it's watching at least this often (cloud-sync.ts heartbeat). */
export const TAB_WATCHING_MS = 2 * 60_000;

/** Is an open tab watching this account right now? Then the server leaves it to the tab. */
export function tabIsWatching(heartbeat: string | null | undefined, now: number): boolean {
  if (!heartbeat) return false;
  const at = Date.parse(heartbeat);
  return Number.isFinite(at) && now - at <= TAB_WATCHING_MS;
}

/**
 * Commission for one side of a trade: none in Jaguar's own accounts; a
 * challenge pays the firm's per-lot commission (the same as the app's sideFee).
 */
export function stateFee(s: PaperState, symbol: string, size: number, price: number) {
  if (s.challenge)
    return commissionPerSide(
      presetById(s.challenge.preset),
      symbol,
      size / lotUnitsOf(symbol),
      valueUsd(symbol, size, price),
    );
  return valueUsd(symbol, size, price) * FEE_RATE_PER_SIDE;
}

export type WatchedTrade = ClosedTrade;

/**
 * Where checking starts for this account. A challenge goes back to its own
 * last check: an open tab may have been watching a different account meanwhile.
 */
export function checkFrom(s: PaperState, checkedTo: number): number {
  const c = s.challenge;
  return c?.checkedAt !== undefined && !c.failedAt && !c.passedAt
    ? Math.min(checkedTo, c.checkedAt)
    : checkedTo;
}

/** Where each open trade / pending order starts being checked (ms). */
export function watchFrom(s: PaperState, checkedTo: number) {
  return {
    positions: s.positions.map((p) => ({
      id: p.id,
      side: p.side,
      stopLoss: p.stopLoss,
      takeProfit: p.takeProfit,
      from: Math.max(p.openedAt, p.levelsAt ?? 0, checkedTo),
      symbol: p.symbol,
      ...catchParts(p),
    })),
    orders: s.pending.map((o) => ({
      id: o.id,
      side: o.side,
      type: o.type,
      price: o.price,
      stopLoss: o.stopLoss,
      takeProfit: o.takeProfit,
      from: Math.max(o.createdAt, checkedTo),
      symbol: o.symbol,
      ...catchParts(o),
    })),
  };
}

/** Replay one market's candles on the account. Returns the new state (or the same one). */
export function watchMarket(
  s: PaperState,
  symbol: string,
  candles: MidCandle[],
  barMs: number,
  checkedTo: number,
  /** Cross pairs: helper rates at an event's moment (cross-rates.ts). Without it, the live ones. */
  ratesFor?: (at: number) => RateSource,
): { state: PaperState; closed: WatchedTrade[]; filled: string[] } {
  const w = watchFrom(s, checkedTo);
  const events = missedEvents(
    candles,
    barMs,
    w.orders.filter((o) => o.symbol === symbol),
    w.positions.filter((p) => p.symbol === symbol),
    (mid, at) => brokerQuote(mid, symbol, at),
  );
  let state = s;
  const closed: WatchedTrade[] = [];
  const filled: string[] = [];
  for (const e of events) {
    const apply = () => {
      if (e.kind === "fill") {
        const o = state.pending.find((x) => x.id === e.id);
        if (!o) return;
        // Your guardrails lock trading today (loss limit, trade cap), or your own safety
        // stop in a challenge holds: the order waits, as in the app.
        if (fillsHeld(state, e.at)) return;
        const c = state.challenge;
        if (c && safetyHoldsFill(c.safety, presetById(c.preset), e.at)) return;
        const fee = stateFee(state, o.symbol, o.size, e.price);
        const pos: Position = {
          id: o.id,
          symbol: o.symbol,
          side: o.side,
          size: o.size,
          entry: e.price,
          // The same as the engine's fillPendingIn: the three copies of the rules agree.
          entryType: o.type,
          stopLoss: o.stopLoss,
          initialStopLoss: o.stopLoss,
          takeProfit: o.takeProfit,
          initialTakeProfit: o.takeProfit,
          balanceAtOpen: state.balance,
          leverage: o.leverage,
          openedAt: e.at,
          ...(o.parts?.length
            ? {
                startSize: o.size,
                parts: o.parts.map((x) => ({ ...x })),
                beAfterFirst: o.beAfterFirst,
              }
            : {}),
          ...(o.wrongIf ? { wrongIf: o.wrongIf } : {}),
          ...(o.forClass ? { forClass: o.forClass } : {}),
        };
        state = {
          ...state,
          balance: state.balance - fee,
          pending: state.pending.filter((x) => x.id !== o.id),
          positions: [...state.positions, pos],
        };
        filled.push(o.id);
      } else if (e.kind === "part") {
        // Take profit in parts: the same banking as the app (take-part.ts).
        const p = state.positions.find((x) => x.id === e.id);
        const banked =
          p && bankPart(p, e.index, e.at, (sym, size, price) => stateFee(state, sym, size, price));
        if (!banked) return;
        state = {
          ...state,
          balance: state.balance + banked.net,
          positions: state.positions.map((x) => (x.id === e.id ? banked.pos : x)),
        };
      } else {
        const p = state.positions.find((x) => x.id === e.id);
        if (!p) return;
        const r = closePosition(state, p, e.price, e.reason, e.at);
        if (!Number.isFinite(r.balanceChange)) return;
        state = {
          ...state,
          balance: state.balance + r.balanceChange,
          positions: state.positions.filter((x) => x.id !== p.id),
          closed: [r.trade, ...state.closed].slice(0, 500),
        };
        closed.push(r.trade);
      }
    };
    if (ratesFor) withRates(ratesFor(e.at), apply);
    else apply();
  }
  return { state, closed, filled };
}

/** The engine's closeIn maths (split parts included), without the browser bits. */
export function closePosition(
  s: PaperState,
  p: Position,
  price: number,
  reason: ClosedTrade["reason"],
  at: number,
): { trade: WatchedTrade; balanceChange: number } {
  const gross = positionPnl(p, price);
  const done = (p.parts ?? []).flatMap((x) => (x.done ? [x.done] : []));
  const fullSize = p.startSize ?? p.size;
  const entryFee = stateFee(s, p.symbol, fullSize, p.entry);
  const exitFee = stateFee(s, p.symbol, p.size, price);
  const swap = p.swap ?? 0;
  const partsPnl = done.reduce((a, d) => a + d.pnl, 0);
  const partsFees = done.reduce((a, d) => a + d.fee, 0);
  const avgExit = done.length
    ? (done.reduce((a, d) => a + d.price * d.size, 0) + price * p.size) / fullSize
    : price;
  return {
    trade: {
      ...p,
      size: fullSize,
      exit: avgExit,
      closedAt: at,
      reason,
      fees: entryFee + exitFee + partsFees,
      swap,
      pnl: gross - entryFee - exitFee + swap + partsPnl,
      closedWhileAway: true,
      ...(helperOf(p.symbol) ? { riskUsd: riskAtStopUsd(p) } : {}),
    },
    balanceChange: gross - exitFee + swap,
  };
}

type Prices = Map<string, { candles: MidCandle[]; barMs: number }>;

/** Every market of one account, in turn (stops, targets, pending orders). */
function replayAll(s: PaperState, prices: Prices, checkedTo: number, before = Infinity) {
  let state = s;
  const closed: WatchedTrade[] = [];
  const filled: string[] = [];
  let upTo = Infinity;
  const symbols = new Set([...s.positions, ...s.pending].map((x) => x.symbol));
  for (const symbol of symbols) {
    const p = prices.get(symbol);
    const candles = p?.candles.filter((c) => c.time < before) ?? [];
    // A cross pair waits for its helper's candles too (GBP/JPY needs USD/JPY):
    // its dollar amounts are never guessed.
    const via = helperOf(symbol);
    const helper = via ? prices.get(via) : undefined;
    if (!p || !p.candles.length || (via && !helper?.candles.length)) {
      upTo = -Infinity;
      continue;
    }
    const r = watchMarket(state, symbol, candles, p.barMs, checkedTo, (at) => ratesAt(prices, at));
    state = r.state;
    closed.push(...r.closed);
    filled.push(...r.filled);
    const last = p.candles[p.candles.length - 1];
    upTo = Math.min(upTo, last.time + p.barMs);
    if (helper) {
      const h = helper.candles[helper.candles.length - 1];
      upTo = Math.min(upTo, h.time + p.barMs);
    }
  }
  return { state, closed, filled, upTo };
}

/** Stop outs one replay can apply before it gives up (each closes one trade). */
const MAX_STOP_OUTS = 50;

/**
 * replayAll, plus the broker's stop out: find the first candle where margin
 * level fell below the line, replay up to it, close the biggest loser there
 * at that candle's worst price, then carry on from that candle.
 */
function replayWithStopOut(s: PaperState, prices: Prices, checkedTo: number, before = Infinity) {
  let state = s;
  let from = checkedTo;
  const closed: WatchedTrade[] = [];
  const filled: string[] = [];
  for (let i = 0; i <= MAX_STOP_OUTS; i++) {
    const run = replayAll(state, prices, from, before);
    const hit = i < MAX_STOP_OUTS ? stopOutIn(state, run, prices, from, before) : undefined;
    if (!hit) {
      closed.push(...run.closed);
      filled.push(...run.filled);
      return { state: run.state, closed, filled, upTo: run.upTo };
    }
    const cut = replayAll(state, prices, from, hit.at);
    closed.push(...cut.closed);
    filled.push(...cut.filled);
    state = cut.state;
    const p = state.positions.find((x) => x.id === hit.id);
    if (p) {
      const r = withRates(ratesAt(prices, hit.at), () =>
        closePosition(state, p, exitPrice(p.side, hit.price, p.symbol, hit.at), "stop-out", hit.at),
      );
      if (Number.isFinite(r.balanceChange)) {
        state = {
          ...state,
          balance: state.balance + r.balanceChange,
          positions: state.positions.filter((x) => x.id !== p.id),
          closed: [r.trade, ...state.closed].slice(0, 500),
        };
        closed.push(r.trade);
      }
    }
    from = hit.at;
  }
  return { state, closed, filled, upTo: -Infinity };
}

/** Where a replay's trades first hit the stop out line (if they did). */
function stopOutIn(
  s: PaperState,
  run: ReturnType<typeof replayAll>,
  prices: Prices,
  from: number,
  before: number,
) {
  const closedAt = new Map(run.closed.map((t) => [t.id, t.closedAt]));
  const opened = [
    ...s.positions,
    ...run.filled.flatMap((id) => {
      const p = run.state.positions.find((x) => x.id === id) ?? run.closed.find((x) => x.id === id);
      return p ? [p] : [];
    }),
  ];
  if (!opened.length) return undefined;
  const candles: Record<string, MidCandle[]> = {};
  let barMs = 60_000;
  for (const [sym, p] of prices) {
    candles[sym] = p.candles;
    barMs = p.barMs;
  }
  const to = Math.min(before, Number.isFinite(run.upTo) ? run.upTo : before);
  if (!Number.isFinite(to)) return undefined;
  return findStopOut({
    balance: s.balance,
    balanceSteps: run.closed.map((t) => ({ at: t.closedAt, change: t.pnl })),
    trades: opened.map((p) => ({
      id: p.id,
      symbol: p.symbol,
      side: p.side,
      openedAt: p.openedAt,
      closedAt: closedAt.get(p.id),
      pnlAt: (mid, at) =>
        withRates(
          ratesAt(prices, at),
          () => positionPnl(p, exitPrice(p.side, mid, p.symbol, at)) + (p.swap ?? 0),
        ),
      // The same margin the engine counts (positionMargin): value at entry over leverage.
      marginAt: (at) =>
        withRates(
          ratesAt(prices, at),
          () => valueUsd(p.symbol, p.size, p.entry) / (p.leverage ?? 1),
        ),
    })),
    candles,
    barMs,
    from,
    to,
    level: STOP_OUT_LEVEL,
  });
}

/**
 * One account, everything a broker (and, for a challenge, the firm) would
 * have done while nobody watched: stops, targets and pending orders, and for
 * a challenge the first moment a loss limit was touched. Then the challenge
 * fails right there: every trade still open closes at that candle's worst
 * price, pending orders are cancelled, and the account copy is marked failed
 * (the app makes it read-only when it loads it).
 */
export function watchAccount(
  s: PaperState,
  prices: Prices,
  checkedTo: number,
  now: number,
): { state: PaperState; closed: WatchedTrade[]; filled: string[]; upTo: number; failed: boolean } {
  checkedTo = checkFrom(s, checkedTo);
  const run = replayWithStopOut(s, prices, checkedTo);
  const c = s.challenge;
  const preset = c && presetById(c.preset);
  if (!c || !preset || c.failedAt || c.passedAt) return { ...run, failed: false };

  // The trades as they were over the window: the ones open at the start, and
  // pending orders that filled; each until it closed (if it did).
  const closedAt = new Map(run.closed.map((t) => [t.id, t.closedAt]));
  const opened = [
    ...s.positions,
    ...run.filled.flatMap((id) => {
      const p = run.state.positions.find((x) => x.id === id) ?? run.closed.find((x) => x.id === id);
      return p ? [p] : [];
    }),
  ];
  const trades: ReplayTrade[] = opened.map((p) => ({
    symbol: p.symbol,
    side: p.side,
    openedAt: p.openedAt,
    closedAt: closedAt.get(p.id),
    pnlAt: (mid, at) =>
      withRates(ratesAt(prices, at), () => positionPnl(p, exitPrice(p.side, mid, p.symbol, at))),
  }));
  const candles: Record<string, MidCandle[]> = {};
  let barMs = 60_000;
  for (const [sym, p] of prices) {
    candles[sym] = p.candles;
    barMs = p.barMs;
  }
  const { breach, day } = findBreach({
    preset,
    startingBalance: s.startingBalance,
    balance: s.balance,
    balanceSteps: run.closed.map((t) => ({ at: t.closedAt, change: t.pnl })),
    trades,
    candles,
    barMs,
    from: checkedTo,
    to: Number.isFinite(run.upTo) ? run.upTo : now,
    day: c,
  });
  if (!breach) {
    const checkedAt = Number.isFinite(run.upTo)
      ? Math.max(run.upTo, c.checkedAt ?? 0)
      : c.checkedAt;
    const changed =
      day.dayKey !== c.dayKey ||
      day.dayBase !== c.dayBase ||
      day.high !== c.high ||
      checkedAt !== c.checkedAt;
    return {
      ...run,
      state: changed ? { ...run.state, challenge: { ...c, ...day, checkedAt } } : run.state,
      failed: false,
    };
  }

  // Replay only up to the breach, then the firm closes everything.
  const cut = replayWithStopOut(s, prices, checkedTo, breach.at);
  let state = cut.state;
  const closed = [...cut.closed];
  for (const p of state.positions) {
    const mid = breach.prices[p.symbol] ?? prices.get(p.symbol)?.candles.at(-1)?.close ?? p.entry;
    const r = withRates(ratesAt(prices, breach.at), () =>
      closePosition(state, p, exitPrice(p.side, mid, p.symbol, breach.at), "rule-break", breach.at),
    );
    state = {
      ...state,
      balance: state.balance + r.balanceChange,
      closed: [r.trade, ...state.closed],
    };
    closed.push(r.trade);
  }
  state = {
    ...state,
    positions: [],
    pending: [],
    closed: state.closed.slice(0, 500),
    challenge: {
      ...c,
      ...day,
      failedAt: breach.at,
      failRule: breach.rule,
      failFloor: breach.floor,
      failEquity: breach.equity,
    },
  };
  return { state, closed, filled: cut.filled, upTo: run.upTo, failed: true };
}
