/**
 * Draft assignments: what a mentor typed but hasn't posted yet (the founder, 19 Dec 2026).
 *
 * A draft is the form exactly as the mentor left it, half finished or not, so it
 * opens again just as it was. It lives only in the mentor's own save
 * (`jaguar-class-drafts`, read by use-drafts.ts), and that save follows them to
 * other devices like the rest of their data. Nothing here goes to the class: an
 * assignment reaches students only when it is posted, through the normal form.
 *
 * Everything read back is checked, field by field. A damaged or odd value becomes
 * an empty one, never a crash, and is checked again in full when it is posted.
 */
import { asRecord, parseStored } from "@/lib/stored";
import { readChart, type ChartMoment } from "../shared/rules/chart-task";
import type { RuleBox, RulesForm } from "../shared/rules/rules-form";
import {
  SESSION_IDS,
  STRICT_RULES,
  type SessionId,
  type StrictRule,
} from "../shared/rules/trade-rules";

/** The assignment form as it is on screen. Numbers stay text, as typed. */
export type DraftForm = {
  onChart: boolean;
  chart: ChartMoment | null;
  title: string;
  symbol: string;
  trades: string;
  rules: RulesForm;
  questions: string[];
  /** "2026-12-21": a day in the class's time zone, or "" when not picked yet. */
  firstDay: string;
  due: string;
  weeks: number;
};

export type TaskDraft = {
  id: string;
  classId: string;
  savedAt: number;
  form: DraftForm;
};

/** Enough for any mentor; the oldest go first past it, so the save never grows without end. */
export const DRAFTS_SIZE = 100;
/** Longer than any box in the form allows, so nothing real is cut. */
const LONGEST_TEXT = 2000;
const MOST_QUESTIONS = 20;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^\d{2}:\d{2}$/;

const text = (v: unknown, longest = LONGEST_TEXT) =>
  typeof v === "string" ? v.slice(0, longest) : "";
const yes = (v: unknown) => v === true;
const day = (v: unknown) => (typeof v === "string" && DAY.test(v) ? v : "");
const clock = (v: unknown) => (typeof v === "string" && CLOCK.test(v) ? v : "");

function box(v: unknown): RuleBox {
  const r = asRecord<Record<string, unknown>>(v);
  return { on: yes(r?.on), value: text(r?.value, 20) };
}

/** Rules as saved, with anything odd switched off rather than guessed. */
export function readRules(v: unknown): RulesForm {
  const r = asRecord<Record<string, unknown>>(v) ?? {};
  const h = asRecord<Record<string, unknown>>(r.hours) ?? {};
  const sessions = Array.isArray(h.sessions) ? h.sessions : [];
  const strict = Array.isArray(r.strict) ? r.strict : [];
  return {
    risk: box(r.risk),
    stop: yes(r.stop),
    reward: box(r.reward),
    dayTrades: box(r.dayTrades),
    dayLoss: box(r.dayLoss),
    hours: {
      on: yes(h.on),
      sessions: SESSION_IDS.filter((id: SessionId) => sessions.includes(id)),
      own: yes(h.own),
      from: clock(h.from),
      to: clock(h.to),
    },
    side: r.side === "buy" || r.side === "sell" ? r.side : null,
    strict: STRICT_RULES.filter((rule: StrictRule) => strict.includes(rule)),
    countBroken: r.countBroken === undefined ? true : yes(r.countBroken),
  };
}

/** One saved form, or null when it isn't one. */
export function readForm(v: unknown): DraftForm | null {
  const f = asRecord<Record<string, unknown>>(v);
  if (!f) return null;
  const weeks = Number(f.weeks);
  return {
    onChart: yes(f.onChart),
    chart: f.chart == null ? null : readChart(f.chart),
    title: text(f.title),
    symbol: text(f.symbol, 40),
    trades: text(f.trades, 10),
    rules: readRules(f.rules),
    questions: (Array.isArray(f.questions) ? f.questions : [])
      .filter((q): q is string => typeof q === "string")
      .slice(0, MOST_QUESTIONS)
      .map((q) => text(q)),
    firstDay: day(f.firstDay),
    due: day(f.due),
    weeks: Number.isInteger(weeks) && weeks >= 1 && weeks <= 52 ? weeks : 1,
  };
}

/** Every draft in the save, newest first. Damaged ones are left out, never the others. */
export function readDrafts(raw: string): TaskDraft[] {
  const list = parseStored<unknown>(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .flatMap((v): TaskDraft[] => {
      const d = asRecord<Record<string, unknown>>(v);
      const form = readForm(d?.form);
      if (!d || !form || typeof d.id !== "string" || typeof d.classId !== "string") return [];
      const savedAt = Number(d.savedAt);
      return [
        {
          id: d.id,
          classId: d.classId,
          savedAt: Number.isFinite(savedAt) ? savedAt : 0,
          form,
        },
      ];
    })
    .toSorted((a, b) => b.savedAt - a.savedAt)
    .slice(0, DRAFTS_SIZE);
}

/** The list with this draft saved: replaced if it was there, otherwise added on top. */
export const withDraft = (list: TaskDraft[], draft: TaskDraft): TaskDraft[] =>
  [draft, ...list.filter((d) => d.id !== draft.id)].slice(0, DRAFTS_SIZE);

export const withoutDraft = (list: TaskDraft[], id: string): TaskDraft[] =>
  list.filter((d) => d.id !== id);

/** One class's drafts, newest first. */
export const draftsOf = (list: TaskDraft[], classId: string) =>
  list.filter((d) => d.classId === classId);

/** What the drafts list says about one: its title, or a plain stand-in while it has none. */
export const draftName = (d: TaskDraft) => d.form.title.trim() || "Untitled assignment";
