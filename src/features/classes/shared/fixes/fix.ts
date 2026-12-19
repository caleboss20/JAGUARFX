/**
 * A corrected chart: a mentor's better version of a closed trade, with their own lines, levels and
 * words on candles. Reading the database's answers safely, checking one before it is sent, and
 * what is different from the student's. No screen and no network here.
 * The rules are in the database (migrations/20261219230000_class_corrected_charts.sql).
 */
import type { Spot } from "@/features/charting/chart-pins";
import { priceDecimals, formatQuote } from "@/lib/format";
import { asList, asRecord } from "@/lib/stored";
import { cleanWords, type ReplyAnswer } from "../server/talk";
import { hasLink } from "../rules/class-text";
import { readClassChart, type ClassChart } from "./class-chart";

export type Levels = {
  side: "buy" | "sell";
  entry: number;
  stop: number | null;
  target: number | null;
};
export type Note = Spot & { words: string };

export type Fix = Levels & {
  id: string;
  /** Only for the student who made the trade and their mentor. */
  trade: string | null;
  words: string;
  chart: ClassChart;
  notes: Note[];
  madeAt: number;
};

/** One in a list, without its chart. */
export type FixRow = {
  id: string;
  trade: string | null;
  symbol: string;
  words: string;
  everyone: boolean;
  madeAt: number;
  seenAt: number | null;
  answer: ReplyAnswer | null;
  /** For the mentor; null for a student. */
  reach: { sentTo: number; seenBy: number; questions: number } | null;
};

/** The same limits as in the database. */
export const MOST = { words: 2000, notes: 10, note: 500 };

const momentOf = (v: unknown) => {
  const at = Date.parse(String(v));
  return Number.isFinite(at) ? at : null;
};
const priceOf = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
const answerOf = (v: unknown): ReplyAnswer | null =>
  v === "got it" || v === "question" ? v : null;

/** Is this a stop or a target on the right side of the entry? */
export const isStop = ({ side, entry }: Levels, price: number) =>
  side === "buy" ? price < entry : price > entry;
export const isTarget = ({ side, entry }: Levels, price: number) =>
  side === "buy" ? price > entry : price < entry;

const readNotes = (value: unknown): Note[] =>
  asList<Record<string, unknown>>(value)
    .flatMap((n) => {
      const price = priceOf(n.price);
      return typeof n.words === "string" && typeof n.at === "number" && price !== null
        ? [{ words: n.words, at: n.at, price }]
        : [];
    })
    .slice(0, MOST.notes);

export function readFix(value: unknown): Fix | null {
  const f = asRecord<Record<string, unknown>>(value);
  const chart = readClassChart(f?.chart);
  const [entry, madeAt] = [priceOf(f?.entry), momentOf(f?.made_at)];
  if (!f || !chart || entry === null || madeAt === null || typeof f.id !== "string") return null;
  const levels: Levels = {
    side: f.side === "sell" ? "sell" : "buy",
    entry,
    stop: priceOf(f.stop),
    target: priceOf(f.target),
  };
  return {
    ...levels,
    id: f.id,
    trade: typeof f.trade === "string" ? f.trade : null,
    words: typeof f.words === "string" ? f.words : "",
    chart,
    notes: readNotes(f.notes),
    madeAt,
  };
}

export const readFixRows = (rows: unknown): FixRow[] =>
  asList<Record<string, unknown>>(rows).flatMap((r) => {
    const madeAt = momentOf(r.made_at);
    if (typeof r.id !== "string" || typeof r.symbol !== "string" || madeAt === null) return [];
    const count = (v: unknown) => (typeof v === "number" ? v : 0);
    return [
      {
        id: r.id,
        trade: typeof r.trade === "string" ? r.trade : null,
        symbol: r.symbol,
        words: typeof r.words === "string" ? r.words : "",
        everyone: r.everyone === true,
        madeAt,
        seenAt: momentOf(r.seen_at),
        answer: answerOf(r.answer),
        reach:
          typeof r.sent_to === "number"
            ? { sentTo: r.sent_to, seenBy: count(r.seen_by), questions: count(r.questions) }
            : null,
      },
    ];
  });

// ------------------------------------------------------------------ writing one --

export type FixDraft = Levels & { words: string; notes: Note[] };

/** Why it can't be sent yet, or null. The database checks the same again. */
export function fixProblem(d: FixDraft): string | null {
  if (!(d.entry > 0)) return "Set an entry first.";
  if (d.stop !== null && !isStop(d, d.stop))
    return `The stop of a ${d.side} goes ${d.side === "buy" ? "under" : "above"} the entry.`;
  if (d.target !== null && !isTarget(d, d.target))
    return `The target of a ${d.side} goes ${d.side === "buy" ? "above" : "under"} the entry.`;
  if (d.notes.some((n) => !cleanWords(n.words))) return "One note on the chart has no words yet.";
  if (cleanWords(d.words).length > MOST.words) return "The words are too long.";
  if (d.notes.some((n) => cleanWords(n.words).length > MOST.note))
    return `Keep each note under ${MOST.note} letters.`;
  if ([d.words, ...d.notes.map((n) => n.words)].some(hasLink))
    return "Leave web addresses out, so students are safe from bad links.";
  return null;
}

/** Turns the trade round: the stop and target keep their distance, on the other side. */
export function turned(d: Levels): Levels {
  const across = (price: number | null) => {
    if (price === null) return null;
    const there = 2 * d.entry - price;
    return there > 0 ? Number(there.toFixed(priceDecimals(there))) : null;
  };
  return {
    side: d.side === "buy" ? "sell" : "buy",
    entry: d.entry,
    stop: across(d.stop),
    target: across(d.target),
  };
}

/** A draft kept in the browser. Anything odd becomes the trade as it was. */
export function readFixDraft(value: unknown, start: Levels): FixDraft {
  const d = asRecord<Record<string, unknown>>(value);
  const entry = priceOf(d?.entry);
  if (!d || entry === null) return { ...start, words: "", notes: [] };
  return {
    side: d.side === "sell" ? "sell" : "buy",
    entry,
    stop: priceOf(d.stop),
    target: priceOf(d.target),
    words: typeof d.words === "string" ? d.words : "",
    notes: readNotes(d.notes),
  };
}

// -------------------------------------------------------------------- comparing --

/** What it aims for, for each 1 it risks: 2 is "1:2". null without a stop or a target. */
export const aimOf = ({ entry, stop, target }: Levels) =>
  stop === null || target === null || stop === entry
    ? null
    : Math.abs(target - entry) / Math.abs(entry - stop);

const aimText = (levels: Levels) => {
  const aim = aimOf(levels);
  return aim === null ? "None" : `1:${Number(aim.toFixed(1))}`;
};
const priceText = (price: number | null) =>
  price === null ? "None" : formatQuote(price, priceDecimals(price));

export type Change = { name: string; mine: string; theirs: string; isSame: boolean };

/** Both versions side by side, in words. */
export function changesBetween(mine: Levels, theirs: Levels): Change[] {
  const rows: [string, (l: Levels) => string][] = [
    ["Direction", (l) => (l.side === "buy" ? "Buy" : "Sell")],
    ["Entry", (l) => priceText(l.entry)],
    ["Stop", (l) => priceText(l.stop)],
    ["Target", (l) => priceText(l.target)],
    ["Risk to reward", aimText],
  ];
  return rows.map(([name, text]) => {
    const [a, b] = [text(mine), text(theirs)];
    return { name, mine: a, theirs: b, isSame: a === b };
  });
}
