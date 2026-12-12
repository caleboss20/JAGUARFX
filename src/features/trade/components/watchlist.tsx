"use client";
/**
 * The Trade page watchlist (in the right-hand panel, trade-side-panel.tsx),
 * laid out like a trading platform's: Instrument, Last and Chg columns,
 * pinned markets on top, then crypto and forex. Prices come from the shared
 * live store (the same feed as the chart), so they change on every tick.
 * Forex prices show their last digit smaller (the pipette). Click a row to
 * open it on the chart; the pin keeps a market at the top.
 *
 * The arranging and price splitting are pure, in ../watchlist.ts.
 */
import { Pin, Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { useLiveTick } from "@/features/market/live-store";
import { MARKETS, isForex, type MarketInfo } from "@/features/market/symbols";
import { formatPercent, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useDropdown } from "@/components/ui/use-dropdown";
import { useLocalPref } from "../use-local-pref";
import { watchlistStep } from "../chart-shortcuts";
import {
  arrangeWatchlist,
  compactName,
  readPins,
  splitQuote,
  stepMarket,
  togglePinned,
  WATCH_FILTERS,
  WATCHLIST_PREF,
  type WatchFilter,
} from "../watchlist";

/** Column widths, shared by the header and every row so they line up. */
const LAST_COL = "w-[4.6rem]";
const CHG_COL = "w-[3.1rem]";
const PIN_COL = "w-6";

export function Watchlist({ symbol, onPick }: { symbol: string; onPick: (s: string) => void }) {
  const [raw, setRaw] = useLocalPref<string>(WATCHLIST_PREF, "");
  const pinnedSymbols = readPins(raw);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<WatchFilter>("all");
  const togglePin = (s: string) => setRaw(JSON.stringify(togglePinned(pinnedSymbols, s)));

  const { pinned, groups } = arrangeWatchlist([...MARKETS], query, filter, pinnedSymbols);
  const empty = pinned.length === 0 && groups.length === 0;
  /** The markets in the order shown, for the arrow keys. */
  const listed = [...pinned, ...groups.flatMap((g) => g.markets)].map((m) => m.symbol);

  const row = (m: MarketInfo) => (
    <WatchRow
      key={m.symbol}
      market={m}
      active={m.symbol === symbol}
      pinned={pinnedSymbols.includes(m.symbol)}
      onPick={() => onPick(m.symbol)}
      onTogglePin={() => togglePin(m.symbol)}
    />
  );

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 px-3 pt-3 pb-2">
        <label className="border-border focus-within:border-brand flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5">
          <Search className="text-muted size-3.5 shrink-0" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all instruments..."
            aria-label="Search markets"
            className="placeholder:text-muted min-w-0 flex-1 bg-transparent text-[12px] outline-none"
          />
        </label>
        <FilterMenu filter={filter} onChange={setFilter} />
      </div>

      <div
        className="text-muted flex items-center gap-2 px-3 pb-1 text-[10.5px] font-medium"
        aria-hidden
      >
        <span className="flex-1 pl-[26px]">Instrument</span>
        <span className={cn(LAST_COL, "text-right")}>Last</span>
        <span className={cn(CHG_COL, "text-right")}>Chg</span>
        <span className={PIN_COL} />
      </div>

      {/* Click the list, then ↓ / Space and ↑ / Shift+Space step through it, like TradingView. */}
      <div
        tabIndex={0}
        aria-label="Markets: arrow keys or Space to step through"
        onKeyDown={(e) => {
          const step = watchlistStep(e);
          if (!step) return;
          e.preventDefault();
          const next = stepMarket(listed, symbol, step);
          if (next) onPick(next);
        }}
        className="outline-none"
      >
        <ul aria-label="Pinned markets">{pinned.map(row)}</ul>
        {groups.map((g) => (
          <section key={g.kind} aria-label={g.label}>
            <p className="text-muted px-3 pt-2.5 pb-1 text-[10.5px] font-semibold">{g.label}</p>
            <ul>{g.markets.map(row)}</ul>
          </section>
        ))}
      </div>
      {empty && (
        <p className="text-muted px-3 py-8 text-center text-[12px]">
          {filter === "pinned" && !query
            ? "Nothing pinned yet. Click the pin beside a market to keep it here."
            : `No market matches "${query}".`}
        </p>
      )}
    </div>
  );
}

function WatchRow({
  market,
  active,
  pinned,
  onPick,
  onTogglePin,
}: {
  market: MarketInfo;
  active: boolean;
  pinned: boolean;
  onPick: () => void;
  onTogglePin: () => void;
}) {
  const name = compactName(market.displayName);
  return (
    <li
      className={cn(
        "group flex items-center gap-2 px-3 transition-colors",
        active ? "bg-brand/10" : "hover:bg-foreground/[0.035]",
      )}
    >
      <button
        type="button"
        onClick={onPick}
        aria-current={active || undefined}
        title={`${market.name}: open on the chart`}
        className="flex h-9 min-w-0 flex-1 items-center gap-2 text-left"
      >
        <CoinBadge symbol={market.symbol} className="size-[18px] shrink-0 text-[8px]" />
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold tracking-tight">
          {name}
        </span>
        <WatchPrice symbol={market.symbol} />
      </button>
      <button
        type="button"
        onClick={onTogglePin}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`}
        title={pinned ? "Unpin" : "Pin to the top"}
        className={cn(
          PIN_COL,
          "grid h-6 shrink-0 place-items-center rounded-md transition-colors",
          pinned
            ? "text-brand-ink"
            : "text-foreground/25 hover:text-foreground group-hover:text-foreground/50",
        )}
      >
        <Pin
          className={cn("size-3.5 rotate-45", pinned && "fill-current")}
          strokeWidth={1.8}
          aria-hidden
        />
      </button>
    </li>
  );
}

/**
 * Last price and today's change. The price is coloured by the day's change
 * (up or down), like a broker's watchlist; forex shows its pipette smaller.
 */
function WatchPrice({ symbol }: { symbol: string }) {
  const tick = useLiveTick(symbol);
  if (!tick)
    return (
      <>
        <span className={cn(LAST_COL, "text-muted text-right text-[12px]")}>—</span>
        <span className={CHG_COL} />
      </>
    );
  const up = tick.changePercent24h >= 0;
  const { main, pipette } = splitQuote(formatQuote(tick.price), isForex(symbol));
  return (
    <>
      <span
        className={cn(
          LAST_COL,
          "tabular shrink-0 text-right text-[12px] font-medium",
          up ? "text-profit" : "text-loss",
        )}
      >
        {main}
        {pipette && <sup className="ml-px text-[8.5px]">{pipette}</sup>}
      </span>
      <span
        className={cn(
          CHG_COL,
          "tabular shrink-0 text-right text-[11px]",
          up ? "text-profit" : "text-loss",
        )}
      >
        {formatPercent(tick.changePercent24h)}
      </span>
    </>
  );
}

function FilterMenu({
  filter,
  onChange,
}: {
  filter: WatchFilter;
  onChange: (f: WatchFilter) => void;
}) {
  const { open, setOpen, ref } = useDropdown();
  const label = WATCH_FILTERS.find((f) => f.id === filter)?.label ?? "All markets";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Show: ${label}`}
        title={`Show: ${label}`}
        className={cn(
          "border-border grid size-8 place-items-center rounded-lg border transition-colors",
          filter !== "all" ? "text-brand-ink border-brand/40" : "text-muted hover:text-foreground",
        )}
      >
        <SlidersHorizontal className="size-3.5" />
      </button>
      {open && (
        <div
          role="menu"
          className="border-border bg-surface absolute top-full right-0 z-50 mt-1 w-40 rounded-lg border p-1 shadow-lg"
        >
          {WATCH_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="menuitemradio"
              aria-checked={filter === f.id}
              onClick={() => {
                onChange(f.id);
                setOpen(false);
              }}
              className={cn(
                "w-full rounded-md px-2.5 py-1.5 text-left text-[12px]",
                filter === f.id ? "bg-brand/10 font-medium" : "hover:bg-foreground/5",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
