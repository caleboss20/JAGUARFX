"use client";
/** A setup-to-avoid's record against your own paper trades (see avoid.ts). */
import { useMemo } from "react";
import { intervalSpec } from "@/features/market/symbols";
import { usePaperAccount, type PaperState } from "@/features/trade/paper-engine";
import { avoidRecord, type YourTrade } from "./avoid";
import { SHADOW_BARS, type HuntMatch, type HuntSetup } from "./hunt";

/** The record, from the paper account's trades (null for an ordinary setup). */
export function avoidRecordFor(
  setup: HuntSetup | undefined,
  matches: HuntMatch[],
  account: Pick<PaperState, "closed" | "positions">,
) {
  {
    if (!setup?.avoid) return null;
    const trades: YourTrade[] = [
      ...account.closed.map((t) => ({
        symbol: t.symbol,
        side: t.side,
        openedAt: t.openedAt,
        pnl: t.pnl,
      })),
      ...account.positions.map((p) => ({ symbol: p.symbol, side: p.side, openedAt: p.openedAt })),
    ];
    const window = SHADOW_BARS * (intervalSpec(setup.interval)?.ms ?? 3_600_000);
    return avoidRecord(
      matches.filter((m) => m.setupId === setup.id),
      setup,
      trades,
      window,
    );
  }
}

export function useAvoidRecord(setup: HuntSetup | undefined, matches: HuntMatch[]) {
  const account = usePaperAccount();
  return useMemo(() => avoidRecordFor(setup, matches, account), [setup, matches, account]);
}
