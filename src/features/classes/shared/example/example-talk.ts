/**
 * What the example mentor wrote: one reply on each student's latest trade. The student who
 * traded last has a question, so a mentor sees how that looks. The example student's own
 * page gets one student, whose reply still waits for an answer. Words about an entry that was
 * too early are pinned to that entry.
 */
import type { Student } from "../rules/class-rules";
import type { Reply, Talk } from "../server/talk";
import { exampleEntry } from "./example-replay";

const HOUR = 3_600_000;

export function exampleTalk(students: Student[]): Talk {
  const latest = students
    .flatMap((s) => [...s.trades].sort((a, b) => b.closedAt - a.closedAt).slice(0, 1))
    .sort((a, b) => b.closedAt - a.closedAt);
  const asks = (i: number) => i === 0 && students.length > 1;
  const replies = latest.map((t, i): Reply => ({
    id: `example-${t.id}`,
    trade: t.id,
    words:
      t.resultPct > 0
        ? "Good patience on this one.\nNext time, write down why you picked that target."
        : "The idea was fine, but you were early.\nWait for the candle to close first.",
    madeAt: t.closedAt + HOUR,
    seenAt: asks(i) ? t.closedAt + 2 * HOUR : null,
    answer: asks(i) ? "question" : null,
    spot: t.resultPct > 0 ? null : { at: t.openedAt, price: exampleEntry(t.symbol) },
  }));
  return { replies, reviewed: new Map(latest.map((t) => [t.id, t.closedAt + HOUR])) };
}
