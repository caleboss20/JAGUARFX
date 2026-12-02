"use client";
/**
 * Live unrealized P&L of every open paper position, summed, in USD.
 * Re-computes on every live price tick and every account change.
 * Returns a plain number, so React only re-renders when the value changes.
 */
import { useSyncExternalStore } from "react";
import { getLiveTick, onLiveTicks } from "@/features/market/live-store";
import { usePaperAccount, unrealizedPnl } from "./paper-engine";

export function useOpenPnl(): number {
  const account = usePaperAccount();
  return useSyncExternalStore(
    onLiveTicks,
    () =>
      account.positions.reduce((sum, p) => {
        const tick = getLiveTick(p.symbol);
        return tick ? sum + unrealizedPnl(p, tick.price) : sum;
      }, 0),
    () => 0,
  );
}
