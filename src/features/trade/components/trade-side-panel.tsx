"use client";
/**
 * The right-hand panel on the Trade page, with three tabs (like EdgeFlo's):
 *
 *   Watchlist   every market, live price and day change; star the ones you
 *               follow to keep them on top; click one to open it on the chart
 *   Alerts      your price alerts, each with a remove button
 *   Plan        your active plan, readable while you trade (plan-side-panel.tsx)
 *
 * Opened from the slim strip of icons at the right edge of the Trade page
 * (SideRail, below), always visible like TradingView's and EdgeFlo's: click
 * an icon to open that tab, click it again to close. The tab you used last
 * is remembered.
 */
import { Bell, ListChecks, Search, Star, Target, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { MARKETS, marketInfo } from "@/features/market/symbols";
import { PlanSidePanel } from "@/features/plan/components/plan-side-panel";
import { formatQuote } from "@/lib/format";
import { parseStored } from "@/lib/stored";
import { cn } from "@/lib/utils";
import { removePriceAlert, usePriceAlerts } from "../price-alerts";
import { useLocalPref } from "../use-local-pref";
import { LivePrice } from "./market-picker";

export type SideTab = "watchlist" | "alerts" | "plan";
export const SIDE_TAB_PREF = "jaguar-side-tab";
/** A first visit opens the Watchlist: the tab people look for first. */
const DEFAULT_SIDE_TAB: SideTab = "watchlist";
/** The markets you starred, in the order you starred them. */
const WATCHLIST_PREF = "jaguar-watchlist";

const TABS: { id: SideTab; label: string; Icon: typeof Bell }[] = [
  { id: "watchlist", label: "Watchlist", Icon: ListChecks },
  { id: "alerts", label: "Alerts", Icon: Bell },
  { id: "plan", label: "Plan", Icon: Target },
];

/** The remembered tab; anything unknown in storage falls back to the Watchlist. */
function useSideTab(): [SideTab, (tab: SideTab) => void] {
  const [raw, setRaw] = useLocalPref<string>(SIDE_TAB_PREF, DEFAULT_SIDE_TAB);
  const tab = TABS.some((t) => t.id === raw) ? (raw as SideTab) : DEFAULT_SIDE_TAB;
  return [tab, setRaw];
}

/**
 * The always-visible strip at the right edge: one icon (with its name) per
 * tab. Outside the chart, so the chart stays clean.
 */
export function SideRail({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [tab, setTab] = useSideTab();
  return (
    <nav
      aria-label="Watchlist, alerts and plan"
      className="border-border bg-surface flex w-[52px] shrink-0 flex-col items-center gap-1 border-l py-2"
    >
      {TABS.map(({ id, label, Icon }) => {
        const active = open && tab === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            title={active ? `Close ${label.toLowerCase()}` : `Open ${label.toLowerCase()}`}
            onClick={() => {
              if (active) return onOpenChange(false);
              setTab(id);
              onOpenChange(true);
            }}
            className={cn(
              "flex w-11 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium transition-colors",
              active
                ? "bg-foreground/[0.07] text-foreground"
                : "text-muted hover:text-foreground hover:bg-foreground/5",
            )}
          >
            <Icon className="size-[18px]" strokeWidth={1.6} aria-hidden />
            {label}
          </button>
        );
      })}
    </nav>
  );
}

export function TradeSidePanel({
  symbol,
  onSymbolChange,
  onClose,
}: {
  symbol: string;
  onSymbolChange: (symbol: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useSideTab();
  return (
    <div className="flex h-full flex-col">
      <div className="border-border flex h-11 shrink-0 items-center gap-0.5 border-b px-2">
        <div role="tablist" aria-label="Side panel" className="flex items-center gap-0.5">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium transition-colors",
                tab === id
                  ? "bg-foreground/[0.06] text-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the side panel"
          title="Close"
          className="text-muted hover:text-foreground hover:bg-foreground/5 ml-auto grid size-7 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "watchlist" && <Watchlist symbol={symbol} onPick={onSymbolChange} />}
        {tab === "alerts" && <AlertsList onPick={onSymbolChange} />}
        {tab === "plan" && <PlanSidePanel onClose={onClose} bare />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Watchlist
// ---------------------------------------------------------------------------

function Watchlist({ symbol, onPick }: { symbol: string; onPick: (s: string) => void }) {
  const [raw, setRaw] = useLocalPref<string>(WATCHLIST_PREF, "");
  const starred = parseStored<string[]>(raw, []).filter((s) => marketInfo(s));
  const [query, setQuery] = useState("");
  const toggle = (s: string) =>
    setRaw(JSON.stringify(starred.includes(s) ? starred.filter((x) => x !== s) : [...starred, s]));

  const q = query.trim().toLowerCase();
  const rows = useMemo(
    () =>
      MARKETS.filter(
        (m) =>
          !q ||
          m.displayName.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.symbol.toLowerCase().includes(q),
      ),
    [q],
  );
  const pinned = starred.map((s) => rows.find((m) => m.symbol === s)).filter((m) => !!m);
  const rest = rows.filter((m) => !starred.includes(m.symbol));

  const row = (m: (typeof MARKETS)[number]) => (
    <li key={m.symbol} className="group flex items-center">
      <button
        type="button"
        onClick={() => onPick(m.symbol)}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-left",
          m.symbol === symbol ? "bg-brand/10" : "hover:bg-foreground/[0.04]",
        )}
      >
        <CoinBadge symbol={m.symbol} className="size-6 text-[9px]" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] font-semibold">{m.displayName}</span>
          <span className="text-muted block truncate text-[10.5px]">{m.name}</span>
        </span>
        <LivePrice symbol={m.symbol} align="right" small />
      </button>
      <button
        type="button"
        onClick={() => toggle(m.symbol)}
        aria-pressed={starred.includes(m.symbol)}
        aria-label={starred.includes(m.symbol) ? `Unpin ${m.displayName}` : `Pin ${m.displayName}`}
        title={starred.includes(m.symbol) ? "Unpin from the top" : "Pin to the top"}
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-md",
          starred.includes(m.symbol)
            ? "text-brand-ink"
            : "text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        )}
      >
        <Star className={cn("size-3.5", starred.includes(m.symbol) && "fill-current")} />
      </button>
    </li>
  );

  return (
    <div className="p-2">
      <label className="border-border focus-within:border-brand flex h-8 items-center gap-2 rounded-md border px-2">
        <Search className="text-muted size-3.5" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search markets"
          aria-label="Search markets"
          className="min-w-0 flex-1 bg-transparent text-[12px] outline-none"
        />
      </label>
      {pinned.length > 0 && (
        <>
          <p className="text-muted px-2 pt-3 pb-1 text-[10px] font-semibold tracking-[0.1em] uppercase">
            Pinned
          </p>
          <ul>{pinned.map(row)}</ul>
        </>
      )}
      <p className="text-muted px-2 pt-3 pb-1 text-[10px] font-semibold tracking-[0.1em] uppercase">
        {pinned.length ? "All markets" : "Markets"}
      </p>
      <ul>{rest.map(row)}</ul>
      {rows.length === 0 && (
        <p className="text-muted px-2 py-6 text-center text-[12px]">
          No market matches &ldquo;{query}&rdquo;.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

function AlertsList({ onPick }: { onPick: (s: string) => void }) {
  const alerts = usePriceAlerts();
  if (!alerts.length)
    return (
      <div className="p-4 text-[12.5px] leading-relaxed">
        <p className="font-semibold">No price alerts yet.</p>
        <p className="text-muted mt-1">
          Move the mouse over the chart and click the small + beside the price, then &ldquo;Add an
          alert here&rdquo;. Jaguar tells you when price gets there.
        </p>
      </div>
    );
  return (
    <ul className="p-2">
      {alerts.map((a) => (
        <li key={a.id} className="group flex items-center">
          <button
            type="button"
            onClick={() => onPick(a.symbol)}
            className="hover:bg-foreground/[0.04] flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-left"
          >
            <CoinBadge symbol={a.symbol} className="size-6 text-[9px]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold">
                {marketInfo(a.symbol)?.displayName ?? a.symbol}
              </span>
              <span className="text-muted block text-[10.5px]">
                {a.triggeredAt
                  ? "Rang"
                  : `When price ${a.direction === "above" ? "rises to" : "falls to"}`}
              </span>
            </span>
            <span className="tabular text-[12px] font-medium">{formatQuote(a.price)}</span>
          </button>
          <button
            type="button"
            onClick={() => removePriceAlert(a.id)}
            aria-label={`Remove the alert at ${formatQuote(a.price)}`}
            title="Remove this alert"
            className="text-muted hover:text-foreground grid size-7 shrink-0 place-items-center rounded-md opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Trash2 className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
