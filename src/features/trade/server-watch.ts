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
 * them when you come back.
 */
import { missedEvents, type MidCandle } from "./catch-up";
import { FEE_RATE_PER_SIDE, positionPnl } from "./order-math";
import { brokerQuote } from "./paper-account";
import { valueUsd } from "@/features/market/symbols";
import type { ClosedTrade, PaperState, Position } from "./paper-engine";

export type WatchedTrade = ClosedTrade;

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
): { state: PaperState; closed: WatchedTrade[]; filled: string[] } {
  const w = watchFrom(s, checkedTo);
  const events = missedEvents(
    candles,
    barMs,
    w.orders.filter((o) => o.symbol === symbol),
    w.positions.filter((p) => p.symbol === symbol),
    (mid) => brokerQuote(mid, symbol),
  );
  let state = s;
  const closed: WatchedTrade[] = [];
  const filled: string[] = [];
  for (const e of events) {
    if (e.kind === "fill") {
      const o = state.pending.find((x) => x.id === e.id);
      if (!o) continue;
      const fee = valueUsd(o.symbol, o.size, e.price) * FEE_RATE_PER_SIDE;
      const pos: Position = {
        id: o.id,
        symbol: o.symbol,
        side: o.side,
        size: o.size,
        entry: e.price,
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
      };
      state = {
        ...state,
        balance: state.balance - fee,
        pending: state.pending.filter((x) => x.id !== o.id),
        positions: [...state.positions, pos],
      };
      filled.push(o.id);
    } else {
      const p = state.positions.find((x) => x.id === e.id);
      if (!p) continue;
      const r = closePosition(p, e.price, e.reason, e.at);
      state = {
        ...state,
        balance: state.balance + r.balanceChange,
        positions: state.positions.filter((x) => x.id !== p.id),
        closed: [r.trade, ...state.closed].slice(0, 500),
      };
      closed.push(r.trade);
    }
  }
  return { state, closed, filled };
}

/** The engine's closeIn maths (split parts included), without the browser bits. */
function closePosition(
  p: Position,
  price: number,
  reason: ClosedTrade["reason"],
  at: number,
): { trade: WatchedTrade; balanceChange: number } {
  const gross = positionPnl(p, price);
  const done = (p.parts ?? []).flatMap((x) => (x.done ? [x.done] : []));
  const fullSize = p.startSize ?? p.size;
  const entryFee = valueUsd(p.symbol, fullSize, p.entry) * FEE_RATE_PER_SIDE;
  const exitFee = valueUsd(p.symbol, p.size, price) * FEE_RATE_PER_SIDE;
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
    },
    balanceChange: gross - exitFee + swap,
  };
}
