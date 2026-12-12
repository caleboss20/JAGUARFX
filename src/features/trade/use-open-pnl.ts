"use client";
/**
 * Live unrealized P&L of every open paper position, summed, in USD.
 * Re-computes on every live price tick and every account change.
 * Returns a plain number, so React only re-renders when the value changes.
 */
import { useSyncExternalStore } from "react";
import { getLiveTick, onLiveTicks } from "@/features/market/live-store";
import { markPnl, usePaperAccount } from "./paper-engine";

export function useOpenPnl(): number {
  const account = usePaperAccount();
  return useSyncExternalStore(
    onLiveTicks,
    () =>
      account.positions.reduce((sum, p) => {
        const tick = getLiveTick(p.symbol);
        const pnl = tick ? markPnl(p, tick.price) : 0;
        // A cross pair before its dollar rate arrives (a few seconds): left out, never NaN.
        return Number.isFinite(pnl) ? sum + pnl : sum;
      }, 0),
    () => 0,
  );
}
