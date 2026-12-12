/**
 * Your trading plans, saved in this browser (localStorage).
 *
 * A plan is your playbook for one way of trading: the steps you follow on the
 * chart, what must be true before you enter, how you manage and exit, and
 * your risk rules. One plan is ACTIVE at a time: the Trade screen shows its
 * checklist and the paper engine uses its daily limits.
 *
 * Ready-made TEMPLATES (plans/templates.ts) can be copied into your own plans.
 */
import { asList, asRecord } from "@/lib/stored";
import { useSyncExternalStore } from "react";
import { DEFAULT_RISK, type RiskControls } from "./plan-rules";
import { cleanStepPictures, type Steps } from "./plan-steps";

export type Plan = {
  id: string;
  name: string;
  /** One line: what this plan is about. */
  summary: string;
  /** Marker colour (a CSS colour). */
  color: string;
  /** 1. On the chart: the steps you follow to find a trade. */
  steps: string[];
  /** A chart picture for each step, at the same position ("" = none); see plan-steps.ts. */
  stepPictures?: string[];
  /** 2. Enter only if: the boxes you tick before every trade. */
  criteria: string[];
  /** 3. While in the trade. */
  management: string[];
  /** 4. Getting out. */
  exits: string[];
  notes: string;
  risk: RiskControls;
  /** Example chart pictures you added (small JPEG data URLs). */
  examples: string[];
  /** Pictures of this setup going wrong, or setups not to take. */
  badExamples?: string[];
  createdAt: number;
  reviewedAt?: number;
  /** Which template it came from, if any. */
  from?: string;
};

type State = {
  plans: Plan[];
  activeId?: string;
  /** Ticked "enter only if" boxes for the trade you're preparing, per plan. */
  ticks: Record<string, number[]>;
  /** When you chose your guardrails (required once before your first trade). */
  riskSetAt?: number;
};

const KEY = "jaguar-plans-v1";
const EMPTY: State = { plans: [], ticks: {} };

// ---------------------------------------------------------------------------
// Storage (cached snapshot for useSyncExternalStore, memory fallback)
// ---------------------------------------------------------------------------

const memory = new Map<string, string>();
let cache: { raw: string | null; value: State } = { raw: null, value: EMPTY };
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory.get(KEY) ?? null;
  }
}

/** Text items only (a damaged list keeps its good items). */
const textList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/**
 * A saved plan made whole: plans from an older Jaguar, or a damaged save, get
 * every field they're missing (empty lists, default guardrails), so no page
 * can crash on one.
 */
export function completePlan(p: Plan): Plan {
  const risk = { ...DEFAULT_RISK, ...(asRecord<RiskControls>(p.risk) ?? {}) };
  return {
    ...p,
    id: typeof p.id === "string" ? p.id : String(p.id ?? ""),
    name: typeof p.name === "string" ? p.name : "",
    steps: textList(p.steps),
    stepPictures: cleanStepPictures(p.stepPictures, textList(p.steps).length),
    criteria: textList(p.criteria),
    management: textList(p.management),
    exits: textList(p.exits),
    examples: textList(p.examples),
    notes: typeof p.notes === "string" ? p.notes : "",
    risk: {
      ...risk,
      custom: textList(risk.custom),
      sessions: textList(risk.sessions) as RiskControls["sessions"],
    },
  };
}

export function getPlanState(): State {
  const raw = readRaw();
  if (raw !== cache.raw) {
    let value = EMPTY;
    try {
      const parsed = raw ? { ...EMPTY, ...(asRecord<State>(JSON.parse(raw)) ?? {}) } : EMPTY;
      value = {
        ...parsed,
        plans: asList<Plan>(parsed.plans).map(completePlan),
        ticks: asRecord<State["ticks"]>(parsed.ticks) ?? {},
      };
    } catch {
      /* corrupted: start fresh */
    }
    cache = { raw, value };
  }
  return cache.value;
}

/** Saves; false when the browser refused (storage full or blocked: kept for this visit only). */
function commit(next: State): boolean {
  const raw = JSON.stringify(next);
  let saved = true;
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    memory.set(KEY, raw);
    saved = false;
  }
  listeners.forEach((l) => l());
  return saved;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePlans(): State {
  return useSyncExternalStore(subscribe, getPlanState, () => EMPTY);
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export function getActivePlan(): Plan | undefined {
  const s = getPlanState();
  return s.plans.find((p) => p.id === s.activeId);
}

/** The active plan's risk rules, or the safe defaults when no plan is active. */
export function activeRisk(): RiskControls {
  return getActivePlan()?.risk ?? DEFAULT_RISK;
}

export function useActivePlan(): Plan | undefined {
  const s = usePlans();
  return s.plans.find((p) => p.id === s.activeId);
}

// ---------------------------------------------------------------------------
// Changing
// ---------------------------------------------------------------------------

const uid = () => Math.random().toString(36).slice(2, 10);

export const PLAN_COLORS = ["#ffa31a", "#2962ff", "#16a34a", "#9333ea", "#e11d48", "#0891b2"];

/** A new plan (blank, or copied from a template) that becomes active if it's the first. */
export function createPlan(from?: Partial<Plan>): string {
  const s = getPlanState();
  const plan: Plan = {
    name: "My plan",
    summary: "",
    color: PLAN_COLORS[s.plans.length % PLAN_COLORS.length],
    steps: [],
    criteria: [],
    management: [],
    exits: [],
    notes: "",
    examples: [],
    ...from,
    risk: { ...DEFAULT_RISK, ...from?.risk },
    id: uid(),
    createdAt: Date.now(),
    reviewedAt: undefined,
  };
  commit({ ...s, plans: [...s.plans, plan], activeId: s.activeId ?? plan.id });
  return plan.id;
}

export function updatePlan(id: string, patch: Partial<Plan>) {
  const s = getPlanState();
  commit({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
}

/**
 * A strategy's chart pictures ("What a good setup looks like"). As many as fit:
 * they're saved in this browser, which has room for a few megabytes. When it's
 * full the pictures are put back as they were and you're told, so nothing that
 * looked saved is lost on reload.
 */
export function setExamples(
  id: string,
  examples: string[],
  which: "examples" | "badExamples" = "examples",
): boolean {
  const before = getPlanState();
  const plans = before.plans.map((p) => (p.id === id ? { ...p, [which]: examples } : p));
  if (commit({ ...before, plans })) return true;
  memory.delete(KEY);
  commit(before);
  return false;
}

/**
 * A plan's steps and their pictures, changed together (plan-steps.ts). Like
 * setExamples: when the browser has no room for a new picture, nothing
 * changes and the caller is told (false).
 */
export function setPlanSteps(id: string, next: Steps): boolean {
  const before = getPlanState();
  const plans = before.plans.map((p) =>
    p.id === id ? { ...p, steps: next.steps, stepPictures: next.stepPictures } : p,
  );
  if (commit({ ...before, plans })) return true;
  memory.delete(KEY);
  commit(before);
  return false;
}

/**
 * One tap from the chart: add a picture of it to your active strategy (or
 * your only one). Says which strategy, or why it couldn't.
 */
export function addExample(
  src: string,
  /** A bad setup: under "What a bad setup looks like". */
  bad = false,
): { ok: true; plan: Plan } | { ok: false; reason: "no-plan" | "full"; plan?: Plan } {
  const s = getPlanState();
  const plan = s.plans.find((p) => p.id === s.activeId) ?? s.plans[0];
  if (!plan) return { ok: false, reason: "no-plan" };
  const which = bad ? "badExamples" : "examples";
  return setExamples(plan.id, [...(plan[which] ?? []), src], which)
    ? { ok: true, plan }
    : { ok: false, reason: "full", plan };
}

/** Change some guardrails, merged with the SAVED ones (so quick changes never undo each other). */
export function updateRisk(id: string, patch: Partial<RiskControls>) {
  const s = getPlanState();
  commit({
    ...s,
    plans: s.plans.map((p) => (p.id === id ? { ...p, risk: { ...p.risk, ...patch } } : p)),
    riskSetAt: s.riskSetAt ?? Date.now(), // changing them counts as choosing them
  });
}

/** Have you chosen your guardrails yet? (undefined while the page hydrates) */
export function useRiskSet(): boolean | undefined {
  return useSyncExternalStore(
    subscribe,
    () => getPlanState().riskSetAt !== undefined,
    () => undefined,
  );
}

/**
 * Save the guardrails you picked in the first-trade setup: into your active
 * plan, or a new plan if you have none yet (guardrails live in a plan).
 */
export function chooseGuardrails(patch: Partial<RiskControls>) {
  const active = getActivePlan();
  const id = active
    ? active.id
    : createPlan({ name: "My plan", risk: { ...DEFAULT_RISK, ...patch } });
  if (active) updateRisk(id, patch);
  commit({ ...getPlanState(), riskSetAt: Date.now() });
}

export function deletePlan(id: string) {
  const s = getPlanState();
  const plans = s.plans.filter((p) => p.id !== id);
  const ticks = { ...s.ticks };
  delete ticks[id];
  commit({ plans, ticks, activeId: s.activeId === id ? plans[0]?.id : s.activeId });
}

export function setActivePlan(id: string | undefined) {
  commit({ ...getPlanState(), activeId: id });
}

/** Tick / untick an "enter only if" box for the trade you're preparing. */
export function toggleTick(planId: string, index: number) {
  const s = getPlanState();
  const cur = s.ticks[planId] ?? [];
  const next = cur.includes(index) ? cur.filter((i) => i !== index) : [...cur, index];
  commit({ ...s, ticks: { ...s.ticks, [planId]: next } });
}

/** Clear the active plan's ticks (after a trade is placed: next trade, fresh check). */
export function clearTicks() {
  const s = getPlanState();
  if (!s.activeId || !s.ticks[s.activeId]?.length) return;
  commit({ ...s, ticks: { ...s.ticks, [s.activeId]: [] } });
}

/**
 * What the journal stores with a trade when it opens: which plan was active
 * and how many of its boxes were ticked.
 */
export type PlanSnapshot = { id: string; name: string; ticked: number; total: number };

export function planSnapshot(): PlanSnapshot | undefined {
  const s = getPlanState();
  const plan = s.plans.find((p) => p.id === s.activeId);
  if (!plan) return undefined;
  const ticked = (s.ticks[plan.id] ?? []).filter((i) => i < plan.criteria.length).length;
  return { id: plan.id, name: plan.name, ticked, total: plan.criteria.length };
}
