"use client";
/**
 * The right-hand panel on the Trade page, with three tabs (like EdgeFlo's):
 *
 *   Watchlist   every market, live price and day change; pin the ones you
 *               follow to keep them on top; click one to open it on the chart
 *               (watchlist.tsx)
 *   Alerts      your price and indicator alerts, each with a remove button
 *   Plan        your active plan, readable while you trade (plan-side-panel.tsx)
 *
 * Opened from the slim strip of icons at the right edge of the Trade page
 * (SideRail, below), like TradingView's and EdgeFlo's: click an icon to open
 * that tab, click it again to close. The tab you used last is remembered.
 * The strip itself can be tucked away to a thin handle at the edge (the arrow
 * at its bottom) and pulled back, like the left sidebar; that's remembered too.
 */
import { Bell, ChevronLeft, ChevronRight, ListChecks, Target, Trash2, X } from "lucide-react";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { marketInfo } from "@/features/market/symbols";
import { PlanSidePanel } from "@/features/plan/components/plan-side-panel";
import { formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { alertChart, isWaiting, ruleWords } from "@/features/indicator-alerts/indicator-alerts";
import {
  removeIndicatorAlert,
  useIndicatorAlerts,
} from "@/features/indicator-alerts/use-indicator-alerts";
import { removePriceAlert, usePriceAlerts } from "../price-alerts";
import { useLocalPref } from "../use-local-pref";
import { Watchlist } from "./watchlist";

export type SideTab = "watchlist" | "alerts" | "plan";
export const SIDE_TAB_PREF = "jaguar-side-tab";
/** A first visit opens the Watchlist: the tab people look for first. */
const DEFAULT_SIDE_TAB: SideTab = "watchlist";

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

/** The strip at the right edge tucked away (true) or showing. */
const RAIL_HIDDEN_PREF = "jaguar-side-rail-hidden";

/**
 * The strip at the right edge: one small icon per tab (its name in the
 * tooltip and for screen readers). Outside the chart, so the chart stays
 * clean; the arrow at the bottom tucks it away to a thin handle.
 */
export function SideRail({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [tab, setTab] = useSideTab();
  const [hidden, setHidden] = useLocalPref<boolean>(RAIL_HIDDEN_PREF, false);
  if (hidden)
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        aria-label="Show the watchlist, alerts and plan icons"
        title="Show the watchlist, alerts and plan icons"
        className="border-border bg-surface text-muted hover:text-foreground hover:bg-foreground/5 flex w-3.5 shrink-0 items-center justify-center rounded-lg border transition-colors"
      >
        <ChevronLeft className="size-3" aria-hidden />
      </button>
    );
  return (
    <nav
      aria-label="Watchlist, alerts and plan"
      className="border-border bg-surface flex w-10 shrink-0 flex-col items-center gap-1 rounded-lg border py-2"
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
              "grid size-8 place-items-center rounded-md transition-colors",
              active
                ? "bg-foreground/[0.07] text-foreground"
                : "text-muted hover:text-foreground hover:bg-foreground/5",
            )}
          >
            <Icon className="size-4" strokeWidth={1.6} aria-hidden />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => {
          onOpenChange(false);
          setHidden(true);
        }}
        aria-label="Hide these icons"
        title="Hide these icons (the arrow at the edge brings them back)"
        className="text-muted hover:text-foreground hover:bg-foreground/5 mt-auto grid size-8 place-items-center rounded-md transition-colors"
      >
        <ChevronRight className="size-4" aria-hidden />
      </button>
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
      <div className="border-border flex h-11 shrink-0 items-stretch border-b pr-1">
        <div role="tablist" aria-label="Side panel" className="flex flex-1 items-stretch">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "-mb-px flex flex-1 items-center justify-center gap-1.5 border-b-2 text-[12px] font-medium transition-colors",
                tab === id
                  ? "border-brand text-foreground"
                  : "text-muted hover:text-foreground border-transparent",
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
          className="text-muted hover:text-foreground hover:bg-foreground/5 my-auto ml-1 grid size-7 place-items-center rounded-md"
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
// Alerts
// ---------------------------------------------------------------------------

function AlertsList({ onPick }: { onPick: (s: string) => void }) {
  const alerts = usePriceAlerts();
  const indicatorAlerts = useIndicatorAlerts();
  if (!alerts.length && !indicatorAlerts.length)
    return (
      <div className="p-4 text-[12.5px] leading-relaxed">
        <p className="font-semibold">No alerts yet.</p>
        <p className="text-muted mt-1">
          Move the mouse over the chart and click the small + beside the price, then &ldquo;Add an
          alert here&rdquo;. Jaguar tells you when price gets there. For an indicator (RSI falls
          below 30), use the bell at the top.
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
      {indicatorAlerts.map((a) => (
        <li key={a.id} className="group flex items-center">
          <button
            type="button"
            onClick={() => onPick(a.symbol)}
            className="hover:bg-foreground/[0.04] flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-left"
          >
            <CoinBadge symbol={a.symbol} className="size-6 text-[9px]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold">{alertChart(a)}</span>
              <span className="text-muted block truncate text-[10.5px]">
                {ruleWords(a.rule, !isWaiting(a))}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => removeIndicatorAlert(a.id)}
            aria-label={`Remove the alert: ${ruleWords(a.rule)}`}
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
