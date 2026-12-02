"use client";
/**
 * Bottom panel under the chart: Open positions · Pending orders · Closed positions.
 *
 * Works like EdgeFlo / TradingView's bottom panel:
 *   - Collapsed by default to just its tab strip, so the chart gets the room.
 *   - Click a tab (or the chevron) to open it; click the chevron to fold it away.
 *   - Drag the handle on its top edge to resize it. Open state and height are
 *     remembered (the workspace owns them, see trade-workspace.tsx).
 *
 * Piece 2: empty states only. The paper-trading engine (piece 3) fills the
 * tables and makes "Exit all" close every open position.
 */
import { ChevronUp, Inbox } from "lucide-react";
import { useRef, useState } from "react";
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

/** Height of the tab strip: what's left visible when the panel is collapsed. */
export const POSITIONS_STRIP_HEIGHT = 44;

export function PositionsPanel({
  open,
  onOpenChange,
  onResize,
  getMaxHeight,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called while dragging the top edge, with the new height in px. */
  onResize: (height: number) => void;
  /** Tallest the panel may get (measured when a drag starts). */
  getMaxHeight: () => number;
}) {
  const [tab, setTab] = useState<TabId>("open");
  const current = TABS.find((t) => t.id === tab)!;
  const panelRef = useRef<HTMLDivElement>(null);

  // ---- Drag the top edge to resize (pointer capture keeps it smooth) ----
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    const startY = e.clientY;
    const startHeight = panelRef.current?.getBoundingClientRect().height ?? 0;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!open) onOpenChange(true);
    const maxHeight = getMaxHeight();

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(maxHeight, Math.max(140, startHeight + (startY - ev.clientY)));
      onResize(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div ref={panelRef} className="relative flex h-full min-h-0 flex-col">
      {/* Resize handle, centred on the top border */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize positions panel"
        onPointerDown={startResize}
        className="group absolute inset-x-0 -top-1.5 z-10 flex h-3 cursor-row-resize justify-center"
      >
        <span className="bg-border group-hover:bg-brand mt-1 h-1 w-10 rounded-full transition-colors" />
      </div>

      {/* ---- Tab strip (always visible) ---- */}
      <div
        className="border-border flex shrink-0 items-center gap-2 px-2"
        style={{ height: POSITIONS_STRIP_HEIGHT, borderBottomWidth: open ? 1 : 0 }}
      >
        <div
          role="tablist"
          aria-label="Positions"
          className="no-scrollbar flex flex-1 overflow-x-auto"
        >
          {TABS.map((t) => {
            const selected = open && t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setTab(t.id);
                  if (!open) onOpenChange(true);
                }}
                className={cn(
                  "relative h-11 shrink-0 px-3 text-sm whitespace-nowrap transition-colors",
                  selected ? "text-foreground font-medium" : "text-muted hover:text-foreground",
                )}
              >
                {t.label}
                <span className="bg-surface-raised tabular text-muted ml-1.5 rounded px-1.5 py-0.5 text-xs">
                  0
                </span>
                {selected && (
                  <span className="bg-brand absolute inset-x-3 bottom-0 h-0.5 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled
          className="border-border text-muted h-8 shrink-0 rounded-md border px-3 text-xs font-medium disabled:opacity-60"
          title="Closes every open position (arrives with the trading engine)"
        >
          Exit all
        </button>
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-label={open ? "Collapse positions panel" : "Expand positions panel"}
          aria-expanded={open}
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 shrink-0 place-items-center rounded-md"
        >
          <ChevronUp
            className={cn("size-4 transition-transform duration-200", open && "rotate-180")}
          />
        </button>
      </div>

      {/* ---- Tab content ---- */}
      {open && (
        <div
          role="tabpanel"
          className="text-muted grid min-h-0 flex-1 place-items-center overflow-auto p-6 text-center text-sm"
        >
          <div className="flex flex-col items-center gap-2">
            <Inbox className="size-6 opacity-60" />
            {current.empty}
          </div>
        </div>
      )}
    </div>
  );
}
