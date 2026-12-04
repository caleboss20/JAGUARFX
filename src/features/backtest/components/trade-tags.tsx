"use client";

/**
 * Tags for practice trades: the setup it was ("Breakout") and any mistakes
 * ("Chased price"). Ready-made ones to tap, plus your own. Mistake tags are
 * marked so the patterns can show which ones keep coming back.
 */
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { isMistake, MISTAKE_TAGS, SETUP_TAGS } from "../backtest-engine";

export function TagChip({ tag, onRemove }: { tag: string; onRemove?: () => void }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium",
        isMistake(tag) ? "bg-foreground/[0.07] text-foreground" : "bg-brand/10 text-brand-ink",
      )}
    >
      {tag}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${tag}`}
          className="opacity-60 hover:opacity-100"
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}

/** Tap tags on and off; type your own. `extra` = custom tags used before. */
export function TagPicker({
  value,
  onChange,
  extra = [],
  showMistakes = true,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  extra?: string[];
  showMistakes?: boolean;
}) {
  const [custom, setCustom] = useState("");
  const toggle = (t: string) =>
    onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  const own = [...new Set([...extra, ...value])].filter(
    (t) => !SETUP_TAGS.includes(t) && !MISTAKE_TAGS.includes(t),
  );
  const chip = (t: string) => (
    <button
      key={t}
      type="button"
      onClick={() => toggle(t)}
      aria-pressed={value.includes(t)}
      className={cn(
        "rounded-md border px-2 py-0.5 text-xs",
        value.includes(t)
          ? isMistake(t)
            ? "border-foreground/40 bg-foreground/[0.07] font-semibold"
            : "border-brand bg-brand/10 font-semibold"
          : "border-border hover:bg-foreground/[0.04]",
      )}
    >
      {t}
    </button>
  );
  const add = () => {
    const t = custom.trim().slice(0, 30);
    if (t && !value.includes(t)) onChange([...value, t]);
    setCustom("");
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {SETUP_TAGS.map(chip)}
        {own.map(chip)}
      </div>
      {showMistakes && (
        <>
          <p className="text-muted text-[11px]">Mistakes (be honest, it&apos;s only for you)</p>
          <div className="flex flex-wrap gap-1.5">{MISTAKE_TAGS.map(chip)}</div>
        </>
      )}
      <div className="flex gap-1.5">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Your own tag"
          aria-label="Your own tag"
          className="border-border bg-surface focus:border-brand h-7 min-w-0 flex-1 rounded-md border px-2 text-xs outline-none"
        />
        <button
          type="button"
          onClick={add}
          disabled={!custom.trim()}
          className="border-border hover:bg-foreground/[0.04] flex h-7 items-center gap-1 rounded-md border px-2 text-xs disabled:opacity-40"
        >
          <Plus className="size-3" /> Add
        </button>
      </div>
    </div>
  );
}
