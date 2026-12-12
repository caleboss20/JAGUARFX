"use client";
/**
 * Saved chart layouts: your whole chart setup under a name, back in one click.
 * "Scalping BTC" = 2 charts, BTC 1m + 5m, candles, EMA 9 / 21 + VWAP.
 * "Swing EUR/USD" = 3 charts, 4h / 1h / 15m, Ichimoku.
 *
 * TradingView's free plan keeps 1 layout; here there's no limit. Saved on this
 * device (cloud saving comes with accounts).
 */
import { Bookmark, Check, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isOffered, marketInfo, intervalSpec } from "@/features/market/symbols";
import { cn } from "@/lib/utils";
import { readIndicators, indicatorLabel } from "../indicators";
import { readVelaStudies, velaStudyLabel } from "@/features/charting/vela-indicators";
import { useLocalPref } from "../use-local-pref";
import { isTypingTarget, layoutCommandForKey } from "../chart-shortcuts";
import { learnShortcut } from "../shortcut-tips-store";

export type SavedLayout = {
  name: string;
  savedAt: number;
  /** Number of charts. */
  count: number;
  /** Every pane's market and timeframe (the active one included). */
  panes: { symbol: string; interval: string }[];
  /** Which pane was active. */
  active: number;
  chartType: string;
  /** Saved indicator list (JSON, as in "jaguar-indicators"). */
  indicators: string;
  /** Vela's own indicators (JSON, as in "jaguar-vela-indicators"). */
  velaIndicators?: string;
  showVolume: boolean;
};

const KEY = "jaguar-saved-layouts";

export function readLayouts(raw: string): SavedLayout[] {
  try {
    const list = raw ? (JSON.parse(raw) as SavedLayout[]) : [];
    return Array.isArray(list)
      ? list.filter(
          (l) =>
            l &&
            typeof l.name === "string" &&
            Array.isArray(l.panes) &&
            l.panes.every((p) => isOffered(p.symbol) && intervalSpec(p.interval)),
        )
      : [];
  } catch {
    return [];
  }
}

/** One line describing a layout: "2 charts · BTC/USD 1m, 5m · EMA 9, EMA 21". */
function describe(l: SavedLayout) {
  const charts = l.panes
    .slice(0, l.count)
    .map(
      (p) =>
        `${marketInfo(p.symbol)?.displayName ?? p.symbol} ${intervalSpec(p.interval)?.label ?? p.interval}`,
    )
    .join(", ");
  const ind = [
    ...readIndicators(l.indicators).map(indicatorLabel),
    ...readVelaStudies(l.velaIndicators).map(velaStudyLabel),
  ];
  return [
    `${l.count} chart${l.count === 1 ? "" : "s"}: ${charts}`,
    ind.length
      ? ind.slice(0, 4).join(", ") + (ind.length > 4 ? ` +${ind.length - 4}` : "")
      : "No indicators",
  ].join(" · ");
}

export function SavedLayoutsMenu({
  snapshot,
  onApply,
}: {
  /** The current setup, to save. */
  snapshot: () => Omit<SavedLayout, "name" | "savedAt">;
  onApply: (layout: SavedLayout) => void;
}) {
  const [raw, setRaw] = useLocalPref<string>(KEY, "");
  const layouts = readLayouts(raw);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // TradingView's keys (chart-shortcuts.ts): "." opens this list, Ctrl+S opens it
  // ready to save, with the layout you last saved or opened filled in (Enter updates it).
  const [lastName, setLastName] = useState("");
  const latest = useRef({ lastName });
  useEffect(() => {
    latest.current = { lastName };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || isTypingTarget(e.target) || document.querySelector("dialog[open]")) return;
      const c = layoutCommandForKey(e);
      if (!c) return;
      e.preventDefault(); // Ctrl+S: not the browser's "save page"
      setOpen(true);
      setFlash(null);
      if (c === "save") setName(latest.current.lastName);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const clean = name.trim().slice(0, 40);
  const replacing = layouts.some((l) => l.name === clean);

  function save() {
    if (!clean) return;
    const next: SavedLayout = { ...snapshot(), name: clean, savedAt: Date.now() };
    setRaw(JSON.stringify([...layouts.filter((l) => l.name !== clean), next]));
    setFlash(replacing ? `Updated "${clean}"` : `Saved "${clean}"`);
    setLastName(clean);
    setName("");
  }

  return (
    <div ref={ref} className="relative @max-[40rem]:static">
      <button
        type="button"
        onClick={() => {
          if (!open) learnShortcut("layouts");
          setOpen((o) => !o);
          setFlash(null);
        }}
        aria-expanded={open}
        aria-label="Saved layouts"
        title="Saved layouts: keep your chart setups (charts, timeframes, indicators) under a name. Press . to open, Ctrl+S to save"
        className={cn(
          "grid size-7 place-items-center rounded-md transition-colors",
          open
            ? "bg-foreground text-background"
            : "text-muted hover:text-foreground hover:bg-foreground/5",
        )}
      >
        <Bookmark className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-80 rounded-lg border p-3 text-[12px] shadow-xl">
          <p className="font-semibold">Saved layouts</p>
          <p className="text-muted mt-0.5 text-[11px] leading-snug">
            Keep a whole chart setup (how many charts, markets, timeframes, chart type and
            indicators) under a name, and bring it back in one click.
          </p>
          <form
            className="mt-2.5 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFlash(null);
              }}
              placeholder="Name, e.g. Scalping BTC"
              autoFocus
              aria-label="Layout name"
              className="border-border bg-surface focus:border-brand h-8 min-w-0 flex-1 rounded-md border px-2 text-[12px] outline-none"
            />
            <button
              type="submit"
              disabled={!clean}
              className="bg-brand text-brand-foreground h-8 shrink-0 rounded-md px-3 text-xs font-semibold hover:opacity-90 disabled:opacity-40"
            >
              {replacing ? "Update" : "Save"}
            </button>
          </form>
          <p className="text-muted mt-1 min-h-4 text-[11px]">
            {flash ? (
              <span className="text-foreground inline-flex items-center gap-1 font-medium">
                <Check className="size-3.5" /> {flash}
              </span>
            ) : replacing ? (
              `Replaces your saved "${clean}" with what's on screen now.`
            ) : (
              "Saves what's on screen now."
            )}
          </p>

          <div className="border-border mt-2 border-t pt-2">
            <p className="text-muted text-[10.5px] font-semibold tracking-wide uppercase">
              Your layouts ({layouts.length})
            </p>
            {layouts.length === 0 ? (
              <p className="text-muted mt-1 text-[11px]">
                None yet. Set up your charts, then save.
              </p>
            ) : (
              <ul className="mt-1 max-h-64 space-y-0.5 overflow-y-auto">
                {layouts.map((l) => (
                  <li
                    key={l.name}
                    className="hover:bg-foreground/[0.04] flex items-center gap-1 rounded-md"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onApply(l);
                        setLastName(l.name);
                        setOpen(false);
                      }}
                      className="min-w-0 flex-1 px-1.5 py-1 text-left"
                      title="Open this layout"
                    >
                      <span className="block truncate font-medium">{l.name}</span>
                      <span className="text-muted block truncate text-[10.5px]">{describe(l)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRaw(JSON.stringify(layouts.filter((x) => x.name !== l.name)))
                      }
                      aria-label={`Delete layout ${l.name}`}
                      title="Delete"
                      className="text-muted hover:text-foreground grid size-7 shrink-0 place-items-center rounded"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
