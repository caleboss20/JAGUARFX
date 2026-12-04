/**
 * Imported trades -> Jaguar's ClosedTrade, so the Journal, Dashboard, trade
 * review and every stat work on them exactly like paper trades.
 */
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { FORMAT_NAMES, importedRiskUsd, type ImportedTrade, type ImportResult } from "./parse";

/** How the trade ended, guessed from where it closed (no platform says it plainly). */
function reasonOf(t: ImportedTrade): ClosedTrade["reason"] {
  const near = (level: number | undefined) => {
    if (level === undefined) return false;
    const tolerance = Math.max(Math.abs(t.entry - level) * 0.05, Math.abs(t.entry) * 0.00002);
    return Math.abs(t.exit - level) <= tolerance;
  };
  if (near(t.stopLoss)) return "stop-loss";
  if (near(t.takeProfit)) return "take-profit";
  return "manual";
}

export function toClosedTrades(r: ImportResult): ClosedTrade[] {
  const from = FORMAT_NAMES[r.format];
  return r.trades.map((t) => ({
    id: `imp-${t.ticket}`,
    symbol: t.symbol,
    side: t.side,
    size: t.size,
    entry: t.entry,
    // No stop in the file: the stop sits at entry, so 1R (and R results) read as unknown.
    stopLoss: t.stopLoss ?? t.entry,
    initialStopLoss: t.stopLoss ?? t.entry,
    takeProfit: t.takeProfit,
    openedAt: t.openedAt,
    exit: t.exit,
    closedAt: t.closedAt,
    reason: reasonOf(t),
    pnl: t.pnl,
    fees: -t.commission,
    swap: t.swap,
    riskUsd: importedRiskUsd(t),
    imported: { from, rawSymbol: t.rawSymbol, lots: t.lots },
  }));
}
