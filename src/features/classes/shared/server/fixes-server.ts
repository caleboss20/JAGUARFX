"use client";
/**
 * The calls for corrected charts (fixes/). Who may see and send what is decided in the database
 * (migrations/20261219230000_class_corrected_charts.sql); the answers are read in fixes/fix.ts.
 */
import { asList } from "@/lib/stored";
import { chartToSend, readClassChart, type ClassChart } from "../fixes/class-chart";
import { readFix, readFixRows, type FixDraft } from "../fixes/fix";
import { call } from "./class-server";
import { cleanWords, type ReplyAnswer } from "./talk";

/** Keeps what a student had drawn when they made a class trade. `account` and `trade` are their own. */
export const keepChart = (account: string, trade: string, chart: ClassChart) =>
  call("class_chart_save", { account, trade, chart: chartToSend(chart) });

/** What the student had drawn, for them and their mentor. null: nothing was kept. */
export const chartOfTrade = async (trade: string) =>
  readClassChart(await call("class_chart_read", { trade }));

export const fixesOf = async (classId: string) =>
  readFixRows(await call("class_fixes_read", { class: classId }));
export const openFix = async (fix: string) => readFix(await call("class_fix_read", { fix }));

/** null: the whole class, also those who join later. */
export type Receivers = string[] | null;

const PROBLEMS = new Map<unknown, string>([
  ["open", "This trade is still running. You can correct it once it has closed."],
  ["text", "Some words can't be sent. Use plain words, without web addresses."],
  ["levels", "The stop or the target is on the wrong side of the entry."],
  ["notes", "A note on the chart can't be sent. Use plain words, without web addresses."],
  ["odd", "This chart can't be sent. Remove the last thing you drew and try again."],
  ["nobody", "Pick at least one student who is in the class."],
  ["today", "This class had 50 corrected charts in a day, the most there can be."],
  ["full", "This class has 2,000 corrected charts, the most there can be."],
]);

/** Sends it; the same id twice is one. Gives back a problem in words, or null. */
export async function sendFix(
  id: string,
  trade: string,
  draft: FixDraft,
  chart: ClassChart,
  to: Receivers,
): Promise<string | null> {
  const answer = await call("class_fix_send", {
    fix: id,
    trade,
    words: cleanWords(draft.words),
    chart: chartToSend(chart),
    side: draft.side,
    entry: draft.entry,
    stop: draft.stop,
    target: draft.target,
    notes: draft.notes.map((n) => ({ words: cleanWords(n.words), at: n.at, price: n.price })),
    everyone: to === null,
    students: to ?? [],
  });
  return answer === "ok" ? null : (PROBLEMS.get(answer) ?? "That didn't work. Please try again.");
}

export const removeFix = (fix: string) => call("class_fix_remove", { fix });
/** The student opened it, and may answer. */
export const answerFix = (fix: string, word: ReplyAnswer | null) =>
  call("class_fix_seen", { fix, my_answer: word });

/** Who opened it and what they said, for the mentor. */
export const peopleOfFix = async (fix: string) =>
  asList<Record<string, unknown>>(await call("class_fix_people", { fix })).flatMap((p) =>
    typeof p.student === "string"
      ? [{ student: p.student, isSeen: !!p.seen_at, hasQuestion: p.answer === "question" }]
      : [],
  );
