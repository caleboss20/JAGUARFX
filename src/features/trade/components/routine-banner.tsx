"use client";
/**
 * "Ready to trade?" banner at the start of a session, and your own
 * pre-trade routine: a short checklist you tick once a day.
 *
 * Optional, your choice (trader freedom):
 *   off   a reminder you can dismiss
 *   warn  the checklist shows until it's ticked; you can still trade
 *   lock  orders wait until every item is ticked for today
 */
import { Check, ListChecks, Sparkles, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "jaguar-routine-dismissed";
const SET_KEY = "jaguar-routine";
const DONE_KEY = "jaguar-routine-done";

export type RoutineMode = "off" | "warn" | "lock";
type Routine = { mode: RoutineMode; items: string[] };
const DEFAULT_ITEMS = [
  "Checked the news for today",
  "Read my trading plan",
  "I'm calm and not chasing a loss",
];

const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
const emit = () => listeners.forEach((l) => l());
const today = () => new Date().toDateString();

function read<T>(store: Storage | undefined, key: string, fallback: T): T {
  try {
    const v = store?.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(store: Storage, key: string, v: unknown) {
  try {
    store.setItem(key, JSON.stringify(v));
  } catch {
    // Storage blocked: the setting lasts until reload.
  }
  emit();
}

// One string snapshot so useSyncExternalStore sees stable values.
function snapshot() {
  if (typeof window === "undefined") return "";
  return [
    sessionStorage.getItem(DISMISS_KEY) ?? "",
    localStorage.getItem(SET_KEY) ?? "",
    localStorage.getItem(DONE_KEY) ?? "",
    today(),
  ].join("\u0000");
}

function useRoutineState() {
  const snap = useSyncExternalStore(subscribe, snapshot, () => "server");
  const server = snap === "server";
  const routine = server
    ? { mode: "off" as RoutineMode, items: DEFAULT_ITEMS }
    : read<Routine>(localStorage, SET_KEY, { mode: "off", items: DEFAULT_ITEMS });
  const done = server
    ? { day: "", ticked: [] as string[] }
    : read(localStorage, DONE_KEY, { day: "", ticked: [] as string[] });
  const ticked = done.day === today() ? done.ticked : [];
  const complete = routine.items.every((i) => ticked.includes(i));
  const dismissed = server || read(globalThis.sessionStorage, DISMISS_KEY, false);
  return { server, routine, ticked, complete, dismissed };
}

/** Why orders wait for the routine, or null. Only when you chose "lock". */
export function useRoutineLock(): string | null {
  const { routine, complete } = useRoutineState();
  return routine.mode === "lock" && !complete
    ? "Your routine comes first: tick today's checklist above the chart to trade. You chose this lock in the checklist settings."
    : null;
}

const setRoutine = (r: Routine) => write(localStorage, SET_KEY, r);
const dismiss = () => write(sessionStorage, DISMISS_KEY, true);

export function RoutineBanner() {
  const { server, routine, ticked, complete, dismissed } = useRoutineState();
  const [setup, setSetup] = useState(false);
  const [draft, setDraft] = useState("");
  if (server) return null;

  const toggle = (item: string) => {
    const next = ticked.includes(item) ? ticked.filter((i) => i !== item) : [...ticked, item];
    write(localStorage, DONE_KEY, { day: today(), ticked: next });
  };

  if (setup) {
    return (
      <div className="border-border bg-surface shrink-0 border-b px-4 py-3 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="font-semibold">Your routine</strong>
          <span className="text-muted">If it isn&apos;t ticked today:</span>
          {(
            [
              ["off", "Just remind me"],
              ["warn", "Show the checklist"],
              ["lock", "Lock orders until ticked"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={routine.mode === m}
              onClick={() => setRoutine({ ...routine, mode: m })}
              className={cn(
                "h-7 rounded-md border px-2.5 font-medium",
                routine.mode === m ? "border-brand bg-brand text-white" : "border-border",
              )}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSetup(false)}
            className="bg-foreground text-background ml-auto h-7 rounded-md px-3 font-medium"
          >
            Done
          </button>
        </div>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {routine.items.map((i) => (
            <li
              key={i}
              className="border-border flex items-center gap-1 rounded-md border py-0.5 pr-1 pl-2"
            >
              {i}
              <button
                type="button"
                aria-label={`Remove ${i}`}
                onClick={() =>
                  setRoutine({ ...routine, items: routine.items.filter((x) => x !== i) })
                }
                className="text-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
          <li className="flex gap-1">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add your own step"
              className="border-border bg-surface h-7 w-44 rounded-md border px-2 outline-none"
            />
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => {
                setRoutine({ ...routine, items: [...routine.items, draft.trim()] });
                setDraft("");
              }}
              className="border-border h-7 rounded-md border px-2 font-medium disabled:opacity-45"
            >
              Add
            </button>
          </li>
        </ul>
      </div>
    );
  }

  // Checklist mode: shows until every step is ticked today.
  if (routine.mode !== "off" && !complete) {
    return (
      <div className="border-border bg-brand/10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-4 py-1.5 text-[12px]">
        <span className="flex items-center gap-1.5 font-semibold">
          <ListChecks className="text-brand-ink size-3.5" />
          {routine.mode === "lock" ? "Tick your routine to trade:" : "Your routine:"}
        </span>
        {routine.items.map((i) => {
          const on = ticked.includes(i);
          return (
            <button
              key={i}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(i)}
              className="flex items-center gap-1.5"
            >
              <span
                className={cn(
                  "grid size-4 place-items-center rounded border",
                  on ? "border-brand bg-brand text-white" : "border-border bg-surface",
                )}
              >
                {on && <Check className="size-3" />}
              </span>
              <span className={on ? "text-muted line-through" : ""}>{i}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSetup(true)}
          className="text-muted hover:text-foreground ml-auto underline"
        >
          Change
        </button>
      </div>
    );
  }

  if (dismissed || routine.mode !== "off") return null;

  return (
    <div className="border-border bg-brand/10 flex h-9 shrink-0 items-center gap-3 border-b px-4">
      <p className="flex min-w-0 flex-1 items-center gap-2 truncate text-[12px]">
        <Sparkles className="text-brand-ink size-3.5 shrink-0" />
        <span className="truncate">
          <strong className="font-semibold">Ready to trade today?</strong>{" "}
          <span className="text-muted">
            Check the news, review your plan and reset your mindset before your first trade.
          </span>
        </span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setSetup(true)}
          className="text-muted hover:text-foreground text-[11.5px] font-medium underline"
        >
          Make it a checklist
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="bg-foreground text-background hover:bg-foreground/85 h-6 rounded-md px-2.5 text-[11.5px] font-medium transition-colors"
        >
          Start session
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="text-muted hover:text-foreground grid size-6 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
