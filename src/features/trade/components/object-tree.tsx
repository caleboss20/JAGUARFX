"use client";
/**
 * Object tree: everything drawn on this market's chart, newest first (the one
 * on top of the others). Click a row to select it on the chart; the buttons
 * on each row hide / show, lock / unlock or delete just that drawing.
 */
import { Eye, EyeOff, Lock, Trash2, Unlock, X } from "lucide-react";
import { useDrawings, type Drawing, visibleOn } from "../drawings-store";
import { ALL_TOOLS } from "./drawing-toolbar";
import { cn } from "@/lib/utils";

function nameOf(d: Drawing): string {
  const tool = ALL_TOOLS.find((t) => t.tool === d.type && !t.action);
  return tool?.label ?? d.type;
}

/** The drawing's own words (a note's text or a label), if it has any. */
function detailOf(d: Drawing): string {
  const text = "text" in d ? d.text : d.label;
  return (text ?? "").trim();
}

export function ObjectTree({
  symbol,
  marketName,
  selectedId,
  onSelect,
  onClose,
  interval,
}: {
  /** The chart's timeframe: drawings set to other timeframes are marked. */
  interval?: string;
  symbol: string;
  marketName: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const [drawings, setDrawings] = useDrawings(symbol);
  const rows = [...drawings].reverse();
  const patch = (id: string, change: Partial<Drawing>) =>
    setDrawings(drawings.map((d) => (d.id === id ? ({ ...d, ...change } as Drawing) : d)));

  return (
    <div
      role="dialog"
      aria-label="Object tree"
      className="border-border bg-surface absolute top-2 right-[4.5rem] z-30 flex max-h-[calc(100%-1rem)] w-72 flex-col rounded-xl border shadow-xl"
    >
      <div className="border-border/70 flex items-center gap-2 border-b px-3 py-2.5">
        <p className="text-[13px] font-semibold">Object tree</p>
        <span className="text-muted text-[12px]">
          {drawings.length} on {marketName}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close object tree"
          className="text-muted hover:text-foreground hover:bg-foreground/5 ml-auto grid size-7 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted px-4 py-6 text-center text-[12px] leading-relaxed">
          Nothing drawn yet. Pick a tool on the left and draw on the chart: every line, shape and
          note shows up here, so you can hide, lock or delete it.
        </p>
      ) : (
        <ul className="overflow-y-auto p-1.5">
          {rows.map((d) => {
            const tool = ALL_TOOLS.find((t) => t.tool === d.type && !t.action);
            const Icon = tool?.icon;
            const offHere = !d.hidden && !visibleOn(d, interval);
            const detail = offHere ? "not on this timeframe" : detailOf(d);
            const selected = d.id === selectedId;
            return (
              <li key={d.id}>
                <div
                  className={cn(
                    "group/row flex items-center gap-2 rounded-md py-1 pr-1 pl-2",
                    selected ? "bg-brand/10" : "hover:bg-foreground/5",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(selected ? null : d.id)}
                    aria-pressed={selected}
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-2 py-1 text-left",
                      (d.hidden || offHere) && "opacity-50",
                    )}
                  >
                    {Icon && (
                      <span className="shrink-0" style={{ color: d.color ?? "#2962ff" }}>
                        <Icon className="size-4" strokeWidth={1.4} />
                      </span>
                    )}
                    <span className="min-w-0 truncate text-[12.5px]">
                      {nameOf(d)}
                      {detail && <span className="text-muted"> · {detail}</span>}
                    </span>
                  </button>
                  <RowButton
                    label={d.hidden ? "Show" : "Hide"}
                    on={!!d.hidden}
                    onClick={() => patch(d.id, { hidden: !d.hidden })}
                  >
                    {d.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </RowButton>
                  <RowButton
                    label={d.locked ? "Unlock" : "Lock (can't be moved by accident)"}
                    on={!!d.locked}
                    onClick={() => patch(d.id, { locked: !d.locked })}
                  >
                    {d.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                  </RowButton>
                  <RowButton
                    label="Delete"
                    onClick={() => {
                      setDrawings(drawings.filter((x) => x.id !== d.id));
                      if (selected) onSelect(null);
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </RowButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function RowButton({
  label,
  on,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-md transition-opacity",
        on
          ? "text-brand-ink opacity-100"
          : "text-muted hover:text-foreground hover:bg-foreground/5 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100",
      )}
    >
      {children}
    </button>
  );
}
