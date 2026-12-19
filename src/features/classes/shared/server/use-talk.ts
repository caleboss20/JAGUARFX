"use client";
/**
 * The replies and "seen" marks of one class, kept fresh while the page is open. Both sides
 * use it; the database decides what each may read and do. With `sample` it is the example
 * class: everything can be tried, and nothing is sent or kept.
 */
import { useCallback, useRef, useState } from "react";
import type { Spot } from "@/features/charting/chart-pins";
import { answerReply, markSeen, readTalk, removeReply, sendReply, wordsOf } from "./class-server";
import { cleanWords, NO_TALK, type Reply, type ReplyAnswer, type Talk } from "./talk";
import { useLookAgain } from "./use-look-again";

/** Often: feedback that arrives within seconds is what the homepage promises. Each look only
 * asks for what is new, and only while the page is on screen. */
const LOOK_AGAIN_MS = 10_000;

/** Keep `sample` stable; give the component a key with the class, so a switch starts clean. */
export function useTalk(classId: string, sample?: Talk) {
  const [talk, setTalk] = useState<Talk>(sample ?? NO_TALK);
  const [problem, setProblem] = useState<string | null>(null);
  const [isKnown, setIsKnown] = useState(!!sample);
  /** What was read so far, so the next look only asks for news. */
  const known = useRef<Talk>(NO_TALK);
  const isExample = !!sample;

  const look = useCallback(async () => {
    if (isExample) return;
    try {
      known.current = await readTalk(classId, known.current);
      setTalk(known.current);
      setIsKnown(true);
      setProblem(null);
    } catch (e) {
      setProblem(wordsOf(e)); // and keep what is on screen
    }
  }, [classId, isExample]);
  useLookAgain(look, isExample ? null : LOOK_AGAIN_MS);

  /** Does it in the database, or only on this screen for the example. True when it worked. */
  const change = async (ask: () => Promise<string | null>, pretend: (was: Talk) => Talk) => {
    if (isExample) {
      setTalk(pretend);
      return true;
    }
    try {
      const refused = await ask();
      await look();
      if (refused) setProblem(refused);
      return !refused;
    } catch (e) {
      setProblem(wordsOf(e));
      return false;
    }
  };
  const editOne = (id: string, edit: Partial<Reply>) => (was: Talk) => ({
    ...was,
    replies: was.replies.map((r) => (r.id === id ? { ...r, ...edit } : r)),
  });

  return {
    talk,
    problem,
    isKnown,
    send: (trade: string, text: string, spot: Spot | null = null) =>
      change(
        () => sendReply(trade, cleanWords(text), spot),
        (was) => ({
          replies: [
            ...was.replies,
            {
              id: crypto.randomUUID(),
              trade,
              words: cleanWords(text),
              madeAt: Date.now(),
              seenAt: null,
              answer: null,
              spot,
            },
          ],
          reviewed: new Map(was.reviewed).set(trade, was.reviewed.get(trade) ?? Date.now()),
        }),
      ),
    remove: (id: string) =>
      change(
        () => removeReply(id),
        (was) => ({ ...was, replies: was.replies.filter((r) => r.id !== id) }),
      ),
    /** The student read it; with an answer, what they said. */
    answer: (id: string, word: ReplyAnswer | null) =>
      change(
        () => answerReply(id, word),
        editOne(id, { seenAt: Date.now(), ...(word && { answer: word }) }),
      ),
    markSeen: (trade: string) =>
      change(
        () => markSeen(classId, [trade]),
        (was) => ({ ...was, reviewed: new Map(was.reviewed).set(trade, Date.now()) }),
      ),
  };
}
export type Talking = ReturnType<typeof useTalk>;
