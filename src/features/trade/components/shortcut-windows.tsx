"use client";
/**
 * The small windows the keyboard shortcuts open (chart-shortcuts.ts), each
 * shown only while it's needed, so the chart stays clean:
 *
 *   - IntervalBox: type a number for a timeframe, like TradingView ("15" Enter).
 *   - GoToDate: Alt+G, jump to a day and time (UTC, like the chart's clock).
 *   - ShortcutsHelp: Ctrl+/, every key, built from SHORTCUT_GROUPS.
 *
 * They hold no trading logic: each one hands its answer back to the chart.
 */
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  intervalProblem,
  SHORTCUT_GROUPS,
  STARTER_SHORTCUTS,
  typedInterval,
  type ShortcutRow,
} from "../chart-shortcuts";
import { readTips, SHORTCUT_TIPS_PREF } from "../shortcut-tips";
import { setShortcutTipsOff } from "../shortcut-tips-store";
import { useLocalPref } from "../use-local-pref";

/** Shared look of the floating boxes over the chart. */
const BOX =
  "border-border bg-surface absolute top-1/2 left-1/2 z-40 -translate-x-1/2 -translate-y-1/2 rounded-xl border p-3 shadow-2xl";

export function IntervalBox({
  initial,
  forex,
  allowCustom,
  onPick,
  onClose,
}: {
  initial: string;
  forex: boolean;
  allowCustom: boolean;
  onPick: (interval: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length); // keep typing after the first key
  }, []);

  function submit() {
    const why = intervalProblem(text, { forex, allowCustom });
    if (why) return setProblem(why);
    onPick(typedInterval(text)!);
    onClose();
  }

  return (
    <div role="dialog" aria-label="Change timeframe" className={cn(BOX, "w-60")}>
      <label className="text-muted block text-[11.5px]" htmlFor="interval-typed">
        Change timeframe
      </label>
      <input
        id="interval-typed"
        ref={input}
        value={text}
        maxLength={6}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setProblem(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          else if (e.key === "Escape") onClose();
        }}
        onBlur={onClose}
        className="border-border focus:border-brand tabular mt-1 h-9 w-full rounded-lg border bg-transparent px-2.5 text-[16px] font-semibold outline-none"
      />
      <p
        className={cn(
          "mt-1.5 text-[11px] leading-snug",
          problem ? "text-foreground" : "text-muted",
        )}
      >
        {problem ?? "15 = 15 minutes, 60 = 1 hour, 4H, 1D, 1W, 3M. Enter to apply."}
      </p>
    </div>
  );
}

/** "2026-12-12" and "14:30" (UTC) as seconds, or null. */
export function utcSeconds(date: string, time: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time || "00:00")) return null;
  const ms = Date.parse(`${date}T${time || "00:00"}:00Z`);
  return Number.isFinite(ms) ? ms / 1000 : null;
}

export function GoToDate({
  onGo,
  onClose,
}: {
  /** Returns why it couldn't go there, or null when it went. */
  onGo: (timeSec: number) => string | null;
  onClose: () => void;
}) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("00:00");
  const [problem, setProblem] = useState<string | null>(null);

  function go() {
    const t = utcSeconds(date, time);
    if (t === null) return setProblem("Pick a date first.");
    const why = onGo(t);
    if (why) setProblem(why);
    else onClose();
  }

  return (
    <div
      role="dialog"
      aria-label="Go to a date"
      className={cn(BOX, "w-72")}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (e.key === "Enter") go();
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold">Go to a date</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <input
          type="date"
          aria-label="Date"
          autoFocus
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setProblem(null);
          }}
          className="border-border focus:border-brand h-9 min-w-0 flex-1 rounded-lg border bg-transparent px-2 text-[12.5px] outline-none"
        />
        <input
          type="time"
          aria-label="Time (UTC)"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="border-border focus:border-brand h-9 w-24 rounded-lg border bg-transparent px-2 text-[12.5px] outline-none"
        />
      </div>
      <p
        className={cn(
          "mt-1.5 text-[11px] leading-snug",
          problem ? "text-foreground" : "text-muted",
        )}
      >
        {problem ?? "Times are UTC, like the clock under the chart."}
      </p>
      <button
        type="button"
        onClick={go}
        className="bg-brand mt-2.5 h-8 w-full rounded-lg text-[12.5px] font-semibold text-white"
      >
        Go
      </button>
    </div>
  );
}

export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tipsRaw] = useLocalPref<string>(SHORTCUT_TIPS_PREF, "");
  const tipsOff = readTips(tipsRaw).off;
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="shortcuts-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="bg-surface text-foreground border-border m-auto max-h-[85vh] w-[min(46rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-2xl backdrop:bg-black/40"
    >
      <div className="border-border flex items-center justify-between border-b px-5 py-3">
        <div>
          <h2 id="shortcuts-title" className="text-[14px] font-semibold">
            Keyboard shortcuts
          </h2>
          <p className="text-muted text-[11.5px]">
            The same keys as TradingView. On a Mac, use Cmd for Ctrl and Option for Alt.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      <section className="border-border border-b px-5 py-4">
        <h3 className="text-[13px] font-semibold">New here? Start with these</h3>
        <p className="text-muted mt-0.5 text-[11.5px]">
          You don&apos;t need them all. Learn these six first; the rest are below when you want
          them.
        </p>
        <ShortcutRows
          rows={STARTER_SHORTCUTS}
          className="mt-2.5 grid gap-x-8 gap-y-1 sm:grid-cols-2"
        />
      </section>
      <div className="grid gap-x-8 gap-y-5 px-5 py-4 sm:grid-cols-2">
        {SHORTCUT_GROUPS.map((g) => (
          <section key={g.title}>
            <h3 className="text-muted mb-1.5 text-[11px] font-semibold tracking-wide uppercase">
              {g.title}
            </h3>
            <ShortcutRows rows={g.rows} className="space-y-1" />
          </section>
        ))}
      </div>
      <label className="border-border text-muted flex items-center gap-2 border-t px-5 py-3 text-[12px]">
        <input
          type="checkbox"
          checked={!tipsOff}
          onChange={(e) => setShortcutTipsOff(!e.target.checked)}
          className="accent-brand"
        />
        Tell me when a button I keep clicking has a faster key (once per button)
      </label>
    </dialog>
  );
}

function ShortcutRows({ rows, className }: { rows: ShortcutRow[]; className: string }) {
  return (
    <ul className={className}>
      {rows.map((r) => (
        <li
          key={r.keys + r.action}
          className="flex items-baseline justify-between gap-3 text-[12.5px]"
        >
          <span>
            {r.action}
            {r.jaguar && <span className="text-muted ml-1.5 text-[10.5px]">Jaguar</span>}
          </span>
          <kbd className="bg-foreground/[0.06] shrink-0 rounded px-1.5 py-0.5 font-sans text-[11px]">
            {r.keys}
          </kbd>
        </li>
      ))}
    </ul>
  );
}
