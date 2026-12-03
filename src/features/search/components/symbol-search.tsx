"use client";
/**
 * TradingView-style symbol search.
 *
 * Trigger:
 *   - Desktop: a rounded "Search (Ctrl+K)" pill in the navbar.
 *   - Phones:  a round search icon button.
 *   - Ctrl+K / Cmd+K opens it from anywhere on the page.
 *
 * Panel (like TradingView's "Symbol Search"):
 *   - Large centered panel on desktop, full screen on phones.
 *   - Big search input, market category tabs, rich result rows with a symbol
 *     badge, full name, live price and 24h change.
 *
 * Uses the native <dialog> element with showModal(): the browser handles the
 * backdrop, Escape to close and keeping keyboard focus inside the dialog.
 *
 * Only crypto is connected today. The other tabs say so instead of showing
 * fake symbols.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { useLiveTick } from "@/features/market/live-store";
import { MARKETS } from "@/features/market/symbols";
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORIES = ["All", "Crypto", "Forex", "Stocks", "Indices", "Commodities"] as const;
type Category = (typeof CATEGORIES)[number];

/** Categories with real data behind them. */
const AVAILABLE: Category[] = ["All", "Crypto", "Forex"];

export function SymbolSearch() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("All");

  const open = () => {
    setQuery("");
    setCategory("All");
    dialogRef.current?.showModal();
    inputRef.current?.focus();
  };
  const close = () => dialogRef.current?.close();

  // Global keyboard shortcut: Ctrl+K (Windows/Linux) or Cmd+K (Mac).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault(); // stop the browser's own Ctrl+K (focus address bar)
        open();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // useMemo: only re-filter when the query or category changes.
  const results = useMemo(() => {
    if (!AVAILABLE.includes(category)) return [];
    const q = query.trim().toLowerCase();
    const pool =
      category === "All" ? MARKETS : MARKETS.filter((m) => m.kind === category.toLowerCase());
    if (!q) return pool;
    return pool.filter((s) =>
      [s.displayName, s.symbol, s.name].some((field) => field.toLowerCase().includes(q)),
    );
  }, [query, category]);

  return (
    <>
      {/* Desktop pill (md and up) */}
      <button
        type="button"
        onClick={open}
        // w-full: the navbar decides the width (it lets the pill grow into free space).
        className="text-muted bg-foreground/10 hover:bg-foreground/15 hidden h-11 w-full items-center gap-3 rounded-full px-5 text-[15px] transition-colors md:flex"
      >
        <Search className="size-[18px]" />
        <span>Search markets, e.g. BTC</span>
        <kbd className="ml-auto font-sans text-xs opacity-70">Ctrl+K</kbd>
      </button>

      {/* Phone icon button (below md) */}
      <button
        type="button"
        onClick={open}
        aria-label="Search markets"
        className="text-foreground hover:bg-foreground/10 grid size-10 place-items-center rounded-full md:hidden"
      >
        <Search className="size-5" />
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Symbol search"
        // Let the results list scroll natively instead of the page's smooth scroll (Lenis).
        data-lenis-prevent
        // Clicking the dark backdrop (which counts as clicking the <dialog> itself) closes it.
        onClick={(e) => e.target === e.currentTarget && close()}
        className={cn(
          "bg-surface text-foreground m-0 h-dvh max-h-none w-full max-w-none p-0",
          "backdrop:bg-black/70 backdrop:backdrop-blur-sm",
          // Desktop: large centered panel (TradingView's is ~800px wide and most of the screen tall)
          "md:border-border md:m-auto md:h-[min(80vh,720px)] md:max-w-3xl md:rounded-2xl md:border md:shadow-2xl",
        )}
      >
        <div className="flex h-full flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-5 md:px-6">
            <h2 className="text-lg font-semibold">Symbol search</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close search"
              className="text-muted hover:text-foreground hover:bg-foreground/10 grid size-9 place-items-center rounded-full"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Big input */}
          <div className="border-border mx-5 mt-4 flex items-center gap-3 border-b pb-3 md:mx-6">
            <Search className="text-muted size-5 shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Symbol, e.g. BTC or Bitcoin"
              className="placeholder:text-muted h-10 flex-1 bg-transparent text-xl outline-none"
            />
          </div>

          {/* Category tabs (scroll sideways on small screens, no scrollbar) */}
          <div
            role="tablist"
            className="no-scrollbar flex gap-2 overflow-x-auto px-5 pt-4 pb-2 md:px-6"
          >
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={category === c}
                onClick={() => setCategory(c)}
                className={cn(
                  "h-8 shrink-0 rounded-full px-4 text-sm font-medium transition-colors",
                  category === c
                    ? "bg-foreground text-background"
                    : "text-foreground/70 hover:text-foreground bg-foreground/5 hover:bg-foreground/10",
                )}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Results */}
          <ul className="no-scrollbar flex-1 overflow-y-auto px-2 pt-2 pb-4 md:px-3">
            {results.map((s) => (
              <ResultRow key={s.symbol} {...s} onSelect={close} />
            ))}

            {results.length === 0 && (
              <li className="text-muted px-4 py-16 text-center text-sm">
                {AVAILABLE.includes(category)
                  ? "No symbols match your search."
                  : `${category} markets are coming soon. Crypto and forex are live today.`}
              </li>
            )}
          </ul>
        </div>
      </dialog>
    </>
  );
}

/** One search result, with its own live price (re-renders on its own). */
function ResultRow({
  symbol,
  displayName,
  name,
  onSelect,
}: {
  symbol: string;
  displayName: string;
  name: string;
  onSelect: () => void;
}) {
  const tick = useLiveTick(symbol);
  const base = displayName.split("/")[0]; // "BTC/USD" -> "BTC"

  return (
    <li>
      <Link
        href={`/trade?symbol=${symbol}`}
        onClick={onSelect}
        className="hover:bg-surface-raised flex items-center gap-3 rounded-lg px-3 py-3"
      >
        {/* Symbol badge (placeholder for real coin logos later) */}
        <span className="bg-brand/15 text-brand-ink grid size-9 shrink-0 place-items-center rounded-full text-[11px] font-bold">
          {base.slice(0, 4)}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{displayName}</span>
          <span className="text-muted block truncate text-xs">{name}</span>
        </span>

        {tick && (
          <span className="tabular text-right">
            <span className="block text-sm">{formatPrice(tick.price)}</span>
            <span
              className={cn(
                "block text-xs",
                tick.changePercent24h >= 0 ? "text-profit" : "text-loss",
              )}
            >
              {formatPercent(tick.changePercent24h)}
            </span>
          </span>
        )}

        <span className="text-muted hidden w-20 text-right text-xs sm:block">
          Crypto
          <span className="text-muted/70 block">Binance</span>
        </span>
      </Link>
    </li>
  );
}
