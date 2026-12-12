/**
 * The Trade page watchlist's logic, kept pure so it's tested
 * (watchlist.test.ts); the list itself is components/watchlist.tsx.
 *
 *   arrangeWatchlist  search + filter, pinned markets first, the rest grouped
 *                     by kind (crypto, forex), like a broker's watchlist
 *   splitQuote        a forex price with its last digit (the pipette, a
 *                     tenth of a pip) apart, so it can be shown smaller:
 *                     1.0907⁵, the way trading platforms show forex prices
 *   compactName       "EUR/USD" -> "EURUSD", the platform style
 */
import { parseStored } from "@/lib/stored";
import { marketInfo, type MarketInfo as Market } from "@/features/market/symbols";

/** The markets you pinned, in the order you pinned them (a JSON list of symbols). */
export const WATCHLIST_PREF = "jaguar-watchlist";

/** The saved pins, with anything that isn't one of our markets dropped. */
export function readPins(raw: string): string[] {
  return parseStored<string[]>(raw, []).filter((s) => typeof s === "string" && !!marketInfo(s));
}

/** Pinned on or off. */
export function togglePinned(pins: string[], symbol: string): string[] {
  return pins.includes(symbol) ? pins.filter((x) => x !== symbol) : [...pins, symbol];
}

export type WatchFilter = "all" | "crypto" | "forex" | "pinned";

export const WATCH_FILTERS: { id: WatchFilter; label: string }[] = [
  { id: "all", label: "All markets" },
  { id: "crypto", label: "Crypto" },
  { id: "forex", label: "Forex" },
  { id: "pinned", label: "Pinned only" },
];

export type WatchGroup = { kind: Market["kind"]; label: string; markets: Market[] };

const GROUP_LABELS: Record<Market["kind"], string> = { crypto: "Crypto", forex: "Forex" };

/** Does this market match what was typed (symbol, short name or full name)? */
function matches(m: Market, query: string): boolean {
  const q = query.trim().toLowerCase().replace("/", "");
  if (!q) return true;
  return [m.symbol, m.displayName.replace("/", ""), m.name].some((x) =>
    x.toLowerCase().includes(q),
  );
}

/** Pinned markets (in the order you pinned them) and the rest by kind, after search and filter. */
export function arrangeWatchlist(
  markets: Market[],
  query: string,
  filter: WatchFilter,
  pinnedSymbols: string[],
): { pinned: Market[]; groups: WatchGroup[] } {
  const shown = markets.filter(
    (m) => matches(m, query) && (filter === "all" || filter === "pinned" || m.kind === filter),
  );
  const pinned = pinnedSymbols.flatMap((s) => shown.filter((m) => m.symbol === s));
  if (filter === "pinned") return { pinned, groups: [] };
  const rest = shown.filter((m) => !pinnedSymbols.includes(m.symbol));
  const groups = (Object.keys(GROUP_LABELS) as Market["kind"][])
    .map((kind) => ({
      kind,
      label: GROUP_LABELS[kind],
      markets: rest.filter((m) => m.kind === kind),
    }))
    .filter((g) => g.markets.length > 0);
  return { pinned, groups };
}

/** A formatted price split for display: forex shows its last digit (the pipette) smaller. */
export function splitQuote(text: string, forex: boolean): { main: string; pipette: string } {
  if (!forex || !/\.\d{3,}$/.test(text)) return { main: text, pipette: "" };
  return { main: text.slice(0, -1), pipette: text.slice(-1) };
}

/** "EUR/USD" -> "EURUSD". */
export function compactName(displayName: string): string {
  return displayName.replace("/", "");
}

/**
 * The market after (1) or before (-1) `current` in the list as shown, for
 * the watchlist's arrow keys. Stops at the ends; with `current` not in the
 * list, the first one.
 */
export function stepMarket(listed: string[], current: string, step: 1 | -1): string | null {
  if (listed.length === 0) return null;
  const i = listed.indexOf(current);
  if (i < 0) return listed[0];
  return listed[Math.min(listed.length - 1, Math.max(0, i + step))];
}
