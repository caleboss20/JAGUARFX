/**
 * What a mentor wrote on trades, and which trades they looked at. Reading the
 * database's answers safely and the small questions the screens ask about them; no
 * screen and no network here. The calls are in class-server.ts, the timer in use-talk.ts.
 *
 * It is not a chat: the mentor writes on a trade, the student answers with one of two
 * buttons. The rules are in the database (migrations/20261219160000_class_trust.sql).
 */
import type { Spot } from "@/features/charting/chart-pins";
import { asList } from "@/lib/stored";
import { cleanText, hasLink } from "../rules/class-text";

/** The student's two answers, as the database spells them. */
export type ReplyAnswer = "got it" | "question";

export type Reply = {
  id: string;
  /** The trade's id in the class. */
  trade: string;
  words: string;
  madeAt: number;
  seenAt: number | null;
  answer: ReplyAnswer | null;
  /** The exact spot on the chart it is about, when the mentor picked one. */
  spot: Spot | null;
};

/** Everything said about the trades of one class, as far as this person may see it. */
export type Talk = {
  /** Oldest first. */
  replies: Reply[];
  /** When the mentor marked a trade as seen, by trade. */
  reviewed: Map<string, number>;
};
export const NO_TALK: Talk = { replies: [], reviewed: new Map() };

/** The same limit as in the database. */
export const MOST_LETTERS = 1000;

/** A moment from the database, or null. */
const momentOf = (v: unknown) => {
  const at = Date.parse(String(v));
  return Number.isFinite(at) ? at : null;
};

/** A spot needs both its moment and a price; half of one is none. */
function spotOf(at: unknown, price: unknown): Spot | null {
  const moment = momentOf(at);
  return moment !== null && typeof price === "number" && Number.isFinite(price) && price > 0
    ? { at: moment, price }
    : null;
}

/** Puts one answer on top of what is known. A reply that was taken back goes. */
export function putReplies(known: Reply[], rows: unknown): Reply[] {
  const byId = new Map(known.map((r) => [r.id, r]));
  for (const r of asList<Record<string, unknown>>(rows)) {
    const madeAt = momentOf(r.made_at);
    if (typeof r.id !== "string") continue;
    if (r.removed === true) byId.delete(r.id);
    else if (typeof r.trade === "string" && typeof r.words === "string" && madeAt !== null)
      byId.set(r.id, {
        id: r.id,
        trade: r.trade,
        words: r.words,
        madeAt,
        seenAt: momentOf(r.seen_at),
        answer: r.answer === "got it" || r.answer === "question" ? r.answer : null,
        spot: spotOf(r.spot_at, r.spot_price),
      });
  }
  return [...byId.values()].sort((a, b) => a.madeAt - b.madeAt);
}

export const readReviews = (rows: unknown): Map<string, number> =>
  new Map(
    asList<Record<string, unknown>>(rows).flatMap((r) => {
      const at = momentOf(r.reviewed_at);
      return typeof r.trade === "string" && at !== null ? [[r.trade, at] as const] : [];
    }),
  );

/** What the student still has to answer, the newest first. */
export const unanswered = ({ replies }: Talk) => replies.filter((r) => r.answer === null).reverse();

/**
 * Replies a student has a question about. Writing on that trade again answers it, so it
 * leaves the mentor's list by itself.
 */
export const openQuestions = ({ replies }: Talk) =>
  replies.filter(
    (r) =>
      r.answer === "question" &&
      !replies.some((later) => later.trade === r.trade && later.madeAt > (r.seenAt ?? r.madeAt)),
  );

/** Tidied line by line, so the mentor's line breaks stay. */
export const cleanWords = (text: string) => text.split(/\r?\n/).map(cleanText).join("\n").trim();

/** Why a text can't be sent, or null. The database checks the same again. */
export function wordsProblem(text: string): string | null {
  const words = cleanWords(text);
  if (!words) return "Write something first.";
  if (words.length > MOST_LETTERS)
    return `Keep it under ${MOST_LETTERS.toLocaleString("en-GB")} letters.`;
  return hasLink(words) ? "Leave web addresses out, so students are safe from bad links." : null;
}
