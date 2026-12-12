"use client";
/**
 * Object tree: everything drawn on this market's chart, newest first (the one
 * on top of the others). Click a row to select it on the chart; the buttons
 * on each row hide / show, lock / unlock or delete just that drawing, and its
 * timeframe button picks where it shows (all timeframes, this one and higher,
 * or only this one), so a 4h trend line can stay off the 1m chart. The footer
 * sets where NEW drawings show.
 */
import { Eye, EyeOff, Lock, Trash2, Unlock, X } from "lucide-react";
import {
  choiceOf,
  intervalsFor,
  NEW_DRAWING_TIMEFRAMES_PREF,
  timeframesLabel,
  useDrawings,
  visibleOn,
  type Drawing,
  type TimeframeChoice,
} from "../drawings-store";
import { useLocalPref } from "../use-local-pref";
import { intervalSpec } from "@/features/market/symbols";
import { toolOfDrawing } from "./drawing-toolbar";
import { cn } from "@/lib/utils";

function nameOf(d: Drawing): string {
  return toolOfDrawing(d)?.label ?? "Drawing";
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
  const [newChoice, setNewChoice] = useLocalPref<string>(NEW_DRAWING_TIMEFRAMES_PREF, "all");
  const here = intervalSpec(interval ?? "")?.label ?? interval ?? "this timeframe";
  /** All -> this one and higher -> only this one -> all, from this chart's timeframe. */
  const nextTimeframes = (d: Drawing) => {
    const now = choiceOf(d.intervals, interval);
    const next: TimeframeChoice = now === "all" ? "higher" : now === "higher" ? "only" : "all";
    patch(d.id, { intervals: intervalsFor(next, interval) } as Partial<Drawing>);
  };

  return (
    <div
      role="dialog"
      aria-label="Object tree"
      className="border-border bg-surface absolute top-2 right-[4.5rem] z-30 flex max-h-[calc(100%-1rem)] w-80 flex-col rounded-xl border shadow-xl"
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
            const tool = toolOfDrawing(d);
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
                  <button
                    type="button"
                    onClick={() => nextTimeframes(d)}
                    title={`Shows on: ${timeframesLabel(d.intervals)}. Click to change (all, ${here} and higher, only ${here}).`}
                    aria-label={`Timeframes: ${timeframesLabel(d.intervals)}. Change`}
                    className={cn(
                      "tabular h-6 shrink-0 rounded-md border px-1.5 text-[10.5px] font-medium",
                      d.intervals
                        ? "border-brand/50 text-brand-ink"
                        : "border-border text-muted hover:text-foreground",
                    )}
                  >
                    {timeframesLabel(d.intervals)}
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
      <label className="border-border/70 flex items-center gap-2 border-t px-3 py-2 text-[12px]">
        <span className="min-w-0 flex-1">New drawings show on</span>
        <select
          value={newChoice}
          onChange={(e) => setNewChoice(e.target.value)}
          className="border-border bg-surface h-7 rounded-md border px-1.5 text-[12px]"
        >
          <option value="all">All timeframes</option>
          <option value="higher">This one and higher</option>
          <option value="only">Only this one</option>
        </select>
      </label>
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
