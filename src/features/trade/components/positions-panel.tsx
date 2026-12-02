"use client";
/**
 * Tabs under the chart: Open positions · Pending orders · Closed positions.
 *
 * Piece 1: empty states only. The paper-trading engine (piece 3) fills these
 * tables, and "Exit all" closes every open position.
 */
import { Inbox } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "open", label: "Open positions", empty: "No open positions. Your trades will show here." },
  {
    id: "pending",
    label: "Pending orders",
    empty: "No pending orders. Limit and stop orders wait here.",
  },
  { id: "closed", label: "Closed positions", empty: "No closed trades yet today." },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function PositionsPanel() {
  const [tab, setTab] = useState<TabId>("open");
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-border flex items-center gap-1 border-b px-2">
        <div
          role="tablist"
          aria-label="Positions"
          className="no-scrollbar flex flex-1 overflow-x-auto"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative h-10 shrink-0 px-3 text-sm whitespace-nowrap transition-colors",
                t.id === tab ? "text-foreground font-medium" : "text-muted hover:text-foreground",
              )}
            >
              {t.label} <span className="tabular text-muted">0</span>
              {t.id === tab && (
                <span className="bg-brand absolute inset-x-3 bottom-0 h-0.5 rounded-full" />
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled
          className="border-border text-muted h-8 shrink-0 rounded-md border px-3 text-xs font-medium opacity-60"
        >
          Exit all
        </button>
      </div>

      <div
        role="tabpanel"
        className="text-muted grid flex-1 place-items-center p-6 text-center text-sm"
      >
        <div className="flex flex-col items-center gap-2">
          <Inbox className="size-6 opacity-60" />
          {current.empty}
        </div>
      </div>
    </div>
  );
}
