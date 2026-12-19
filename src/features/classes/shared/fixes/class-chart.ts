/**
 * A chart as classes send it: market, timeframe, a moment, and what is drawn on it. Never prices:
 * each browser loads the candles itself. The other person's drawings are untrusted data, so they
 * are checked on the way out (the database refuses a whole chart for one odd word) and again on
 * the way in. The database's own limits are in migrations/20261219140000_class_lessons.sql.
 */
import { asList, asRecord } from "@/lib/stored";
import type { Drawing } from "@/features/trade/drawings-store";
import { intervalSpec, marketInfo } from "@/features/market/symbols";
import { cleanText, hasLink } from "../rules/class-text";

export type ClassChart = {
  symbol: string;
  interval: string;
  /** In a student's chart: when it was kept. In a corrected one: when the trade began. */
  until: number;
  drawings: Drawing[];
};

const MOST_DRAWINGS = 100;
/** The database takes 60,000 letters for the whole chart; the rest of it is small. */
const MOST_LETTERS = 55_000;
const MOST_WORDS = 200;
const FIELD = /^[A-Za-z0-9_.-]{1,40}$/;

/** Every text and field name inside, however deep, is one the database takes. */
function isSendable(value: unknown): boolean {
  if (typeof value === "string")
    return value.length <= MOST_WORDS && cleanText(value) === value && !hasLink(value);
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isSendable);
  if (value && typeof value === "object")
    return Object.entries(value).every(([key, v]) => FIELD.test(key) && isSendable(v));
  return true;
}

/** The newest drawings that fit. One that can't be sent stays with its owner. */
export function drawingsToSend(drawings: readonly Drawing[]): Drawing[] {
  const out: Drawing[] = [];
  let letters = 0;
  for (const drawing of [...drawings].reverse()) {
    // What isn't set is left out, as it would be when it is saved.
    const plain = JSON.parse(JSON.stringify(drawing)) as Drawing;
    const size = JSON.stringify(plain).length + 1;
    if (!isSendable(plain) || letters + size > MOST_LETTERS) continue;
    letters += size;
    out.unshift(plain);
    if (out.length === MOST_DRAWINGS) break;
  }
  return out;
}

/** As the database wants it. Indicators aren't sent yet, so there are none. */
export const chartToSend = (c: ClassChart) => ({
  symbol: c.symbol,
  interval: c.interval,
  until: Math.round(c.until),
  drawings: drawingsToSend(c.drawings),
  indicators: [],
});

const isPoint = (v: unknown) => {
  const p = asRecord<{ time: unknown; price: unknown }>(v);
  return !!p && Number.isFinite(p.time) && Number.isFinite(p.price);
};

/** A drawing the chart can be given: an id, a kind, and real points. */
function isDrawing(v: unknown): v is Drawing {
  const d = asRecord<Record<string, unknown>>(v);
  if (!d || typeof d.id !== "string" || typeof d.type !== "string" || !isPoint(d.a)) return false;
  return isSendable(d) && ["b", "c"].every((k) => d[k] === undefined || isPoint(d[k]));
}

/** null when it makes no sense as a chart. One odd drawing is left out; the rest still shows. */
export function readClassChart(value: unknown): ClassChart | null {
  const c = asRecord<Record<string, unknown>>(value);
  if (!c || typeof c.symbol !== "string" || !marketInfo(c.symbol)) return null;
  if (typeof c.interval !== "string" || !intervalSpec(c.interval)) return null;
  if (typeof c.until !== "number" || !Number.isFinite(c.until)) return null;
  return {
    symbol: c.symbol,
    interval: c.interval,
    until: c.until,
    drawings: asList<object>(c.drawings).filter(isDrawing).slice(0, MOST_DRAWINGS),
  };
}

/** The same drawings, quiet and grey, to lie under somebody else's. */
export const asBackdrop = (drawings: readonly Drawing[]): Drawing[] =>
  drawings.map((d): Drawing => {
    const id = `mine-${d.id}`;
    const faded = { ...d, id, color: "#8a8d98", dash: "dotted", noFill: true, locked: true };
    if (d.type !== "vela") return faded as Drawing;
    const style = { ...asRecord<object>(d.doc.style), lineColor: "#8a8d98" };
    return { ...faded, doc: { ...d.doc, id, style, locked: true } } as Drawing;
  });
