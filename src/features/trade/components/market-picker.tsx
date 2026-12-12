"use client";
/**
 * Market picker for the order panel (replaces the plain <select>).
 *
 *   [BTC]  BTC/USD            59,712.40
 *          Bitcoin               −2.31%   ▾
 *
 * Opens a searchable list of every market with its live price and 24h change.
 * The list floats to the LEFT of the order panel (over the chart's edge), so it
 * never covers the order form or gets clipped by the panel's scrolling.
 * Keyboard: ↑ / ↓ to move, Enter to pick, Escape to close. Click outside closes.
 */
import { ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { formatPercent, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { useLiveTick } from "@/features/market/live-store";
import { MARKETS, marketInfo } from "@/features/market/symbols";
import { workspaceCommandForKey } from "../chart-shortcuts";

export function MarketPicker({
  symbol,
  onChange,
  variant = "panel",
}: {
  symbol: string;
  onChange: (symbol: string) => void;
  /** "header": the compact symbol box at the top left of the page (like TradingView). */
  variant?: "panel" | "header";
}) {
  const [open, setOpen] = useState(false);
  /**
   * Where the floating list goes. Panel: just left of the order panel, level
   * with the picker. Header: straight under the symbol box.
   */
  const [pos, setPos] = useState<React.CSSProperties>({ top: 0, right: 0 });
  const header = variant === "header";
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const market = marketInfo(symbol)!;

  const q = query.trim().toLowerCase();
  const results = MARKETS.filter(
    (m) => !q || m.displayName.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
  );

  // Close when clicking anywhere outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onResize = () => setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  /** Put the floating list under the box (header) or beside the order panel. */
  function placeList() {
    const btn = rootRef.current?.getBoundingClientRect();
    const panel = rootRef.current?.closest("aside")?.getBoundingClientRect();
    if (!btn) return;
    setPos(
      header
        ? { top: btn.bottom + 6, left: btn.left }
        : {
            top: Math.max(8, Math.min(btn.top, window.innerHeight - 440)),
            right: window.innerWidth - (panel?.left ?? btn.left) + 8,
          },
    );
  }

  // Symbol search, like TradingView: start typing a market's name anywhere on the
  // page (not in a text box) and the list opens with what you typed. A number
  // changes the timeframe instead (chart-shortcuts.ts), and Shift+B / Shift+S
  // get an order ready, as on TradingView.
  useEffect(() => {
    if (!header) return;
    const onKey = (e: KeyboardEvent) => {
      if (open || e.ctrlKey || e.metaKey || e.altKey || !/^[a-z]$/i.test(e.key)) return;
      if (workspaceCommandForKey(e) || document.querySelector("dialog[open]")) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable], [role=dialog], dialog")) return;
      e.preventDefault();
      placeList();
      setQuery(e.key);
      setActive(0);
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // placeList reads the box's position at the moment you type.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [header, open]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      pick(results[active].symbol);
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        type="button"
        onClick={() => {
          placeList();
          setOpen((o) => !o);
          setActive(0);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={header ? `Market: ${market.displayName}. Change market` : undefined}
        title={header ? "Change market" : undefined}
        className={cn(
          header
            ? "bg-foreground/[0.05] hover:bg-foreground/[0.08] -ml-1 flex min-w-[190px] items-center gap-2.5 rounded-full py-1.5 pr-3 pl-3.5 text-left transition-colors"
            : "border-border bg-surface hover:border-foreground/25 flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors",
          open && (header ? "bg-foreground/[0.08]" : "border-foreground/40"),
        )}
      >
        {header && <Search className="text-muted size-3.5 shrink-0" aria-hidden />}
        <CoinBadge symbol={symbol} className={"size-5 text-[8px]"} />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block font-semibold",
              header ? "text-[12px] leading-tight" : "text-[11px] leading-tight",
            )}
          >
            {market.displayName}
          </span>
          {!header && <span className="text-muted block text-[10px]">{market.name}</span>}
        </span>
        {!header && <LivePrice symbol={symbol} align="right" small />}
        <ChevronDown
          className={cn("text-muted size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          className="border-border bg-surface animate-fade-up fixed z-50 w-80 overflow-hidden rounded-xl border shadow-2xl"
          style={pos}
        >
          <label className="border-border flex items-center gap-2 border-b px-3">
            <Search className="text-muted size-4" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              placeholder="Search markets"
              aria-label="Search markets"
              className="h-11 w-full bg-transparent text-[12px] outline-none"
            />
          </label>
          <ul
            id={listId}
            role="listbox"
            aria-label="Markets"
            className="no-scrollbar max-h-80 overflow-y-auto p-1"
          >
            {results.map((m, i) => (
              <li key={m.symbol} role="option" aria-selected={m.symbol === symbol}>
                {/* A small heading where the list moves from crypto to forex */}
                {m.kind !== results[i - 1]?.kind && (
                  <span className="text-muted block px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-[0.1em] uppercase">
                    {m.kind === "forex" ? "Forex & gold" : "Crypto"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => pick(m.symbol)}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left",
                    m.symbol === symbol ? "bg-brand/10" : i === active && "bg-surface-raised",
                  )}
                >
                  <CoinBadge symbol={m.symbol} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-semibold">{m.displayName}</span>
                    <span className="text-muted block text-[10.5px]">{m.name}</span>
                  </span>
                  <LivePrice symbol={m.symbol} align="right" />
                </button>
              </li>
            ))}
            {results.length === 0 && (
              <li className="text-muted px-3 py-6 text-center text-[12px]">
                No market matches “{query}”.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A market's live price and day change, stacked (the market list and the watchlist). */
export function LivePrice({
  symbol,
  align,
  small = false,
}: {
  symbol: string;
  align?: "right";
  small?: boolean;
}) {
  const tick = useLiveTick(symbol);
  if (!tick) return <span className="text-muted text-[10.5px]">—</span>;
  const up = tick.changePercent24h >= 0;
  return (
    <span className={cn("tabular shrink-0 leading-tight", align === "right" && "text-right")}>
      <span className={cn("block font-medium", small ? "text-[11px]" : "text-[12px]")}>
        {formatQuote(tick.price)}
      </span>
      <span
        className={cn(
          "block",
          small ? "text-[10px]" : "text-[10.5px]",
          up ? "text-profit" : "text-loss",
        )}
      >
        {formatPercent(tick.changePercent24h)}
      </span>
    </span>
  );
}
