"use client";
/**
 * Tells you when a firm changes its rules. Each time we re-check a firm's
 * site, a line goes into RULE_CHANGES (newest first). You see the ones you
 * haven't seen yet, once, until you close them.
 */
import { useSyncExternalStore } from "react";
import { Info, X } from "lucide-react";

export const RULE_CHANGES: { id: string; date: string; firm: string; text: string }[] = [
  {
    id: "2026-12-05-check",
    date: "5 Dec 2026",
    firm: "Equity Edge and FTMO",
    text: "Rules re-checked against both firms' own pages. Targets, loss limits, leverage and fees here match them. When a firm changes a rule, you'll see it here.",
  },
];

const KEY = "jaguar-rule-changes-seen";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const seen = () => localStorage.getItem(KEY) ?? "";

export function RuleChanges() {
  const raw = useSyncExternalStore(subscribe, seen, () => null);
  if (raw === null) return null;
  const ids = raw.split(",");
  const fresh = RULE_CHANGES.filter((c) => !ids.includes(c.id));
  if (!fresh.length) return null;
  const close = () => {
    localStorage.setItem(KEY, [...ids, ...fresh.map((c) => c.id)].filter(Boolean).join(","));
    listeners.forEach((l) => l());
  };
  return (
    <div className="border-border bg-surface flex gap-3 rounded-xl border p-4">
      <Info className="text-brand mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2">
        {fresh.map((c) => (
          <p key={c.id} className="text-[13.5px] leading-6">
            <span className="font-semibold">
              {c.firm}, {c.date}:
            </span>{" "}
            {c.text}
          </p>
        ))}
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="text-muted hover:text-foreground grid size-7 shrink-0 place-items-center rounded-md"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
