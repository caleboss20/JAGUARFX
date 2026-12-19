/**
 * How a trade opened, in words: "Buy limit", "Sell stop", "Buy at market". Trades from
 * before 19 Dec 2026 don't know, and say only "Buy" or "Sell". See EntryType.
 */
import type { EntryType, Position } from "./paper-engine";

export function orderText(side: Position["side"], entryType?: EntryType): string {
  const verb = side === "buy" ? "Buy" : "Sell";
  if (entryType === "market") return `${verb} at market`;
  return entryType ? `${verb} ${entryType}` : verb;
}
