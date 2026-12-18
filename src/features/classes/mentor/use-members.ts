"use client";
/**
 * Who is in the mentor's classes, or asking to be.
 *
 * A class lives in two places. The mentor's own save (use-classes.ts) is the
 * one they edit, and it works without a connection. The database keeps a copy
 * of the settings, because that is where students read them, and it is the only
 * place that knows the students. Each look here does both jobs:
 *
 *   1. reads the mentor's classes and students from the database
 *   2. sends any class whose settings differ from the database's copy, so a
 *      change made offline still arrives; the same for assignments and for levels
 *      given by hand
 *   3. reads the trades students made for the class
 *
 * A class the database has never seen is left alone: it goes there with its
 * first invite, and not before (class-page.tsx).
 */
import { useCallback, useRef, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import type { MentorClass } from "../shared/rules/class-rules";
import {
  allMembers,
  cancelSentTask,
  openClasses,
  saveClass,
  sendMove,
  sendTask,
  showPhoto,
  tasksOf,
  tradesOf,
  wordsOf,
} from "../shared/server/class-server";
import { movesToSend, tasksToSend, type ClassTrade } from "../shared/server/class-trades";
import { sameSettings, settingsOf, type Member } from "../shared/server/joining";
import { useLookAgain } from "../shared/server/use-look-again";

/** A student who just asked shows up within this long, without a reload. */
const LOOK_AGAIN_MS = 30_000;

/** The answer of one look at the database. */
type Loaded = {
  members: Member[];
  /** The classes the database knows: those that have had an invite. */
  openIds: Set<string>;
  /** Those where the mentor's photo shows. */
  photoIds: Set<string>;
  /** What students traded, by class. */
  trades: Map<string, ClassTrade[]>;
  /** What went wrong the last time, in words for the mentor. */
  problem: string | null;
  /** False until the first good answer. Until then an empty list means "not known yet". */
  isKnown: boolean;
};
/** Before the first answer, and for someone who isn't signed in. */
const NOTHING: Loaded = {
  members: [],
  openIds: new Set(),
  photoIds: new Set(),
  trades: new Map(),
  problem: null,
  isKnown: false,
};

/**
 * Brings the database's copy of one class up to the mentor's save. Settings go
 * first: an assignment is no use in a class that still has old ones.
 */
async function sendChanges(cls: MentorClass, settings: unknown, members: Member[]) {
  if (!sameSettings(settings, settingsOf(cls))) await saveClass(cls);
  const { add, cancel } = tasksToSend(
    cls.assignments,
    await tasksOf(cls.id, cls.timeZone),
    Date.now(),
  );
  for (const task of add) await sendTask(cls.id, task);
  for (const task of cancel) await cancelSentTask(cls.id, task.id);
  for (const { student, move } of movesToSend(cls, members)) await sendMove(cls.id, student, move);
}

/**
 * One whole look: what is there, what has to be sent, and what students traded.
 * Sending comes before reading, so the answer already includes this mentor's changes.
 */
async function load(classes: MentorClass[], me: string): Promise<Loaded> {
  const [open, members] = await Promise.all([openClasses(), allMembers()]);
  const shared = classes.filter((c) => open.has(c.id));
  // Each on its own: one class that can't be saved mustn't hide the students of the others.
  const sent = await Promise.allSettled(
    shared.map((c) => sendChanges(c, open.get(c.id)?.settings, members)),
  );
  const read = await Promise.allSettled(
    shared.map(async (c) => [c.id, await tradesOf(me, c.id)] as const),
  );
  const failed = [...sent, ...read].find((s) => s.status === "rejected");
  return {
    // A mentor can also be a student elsewhere, and can read that row of their own. It isn't
    // one of their students.
    members: members.filter((m) => open.has(m.classId)),
    openIds: new Set(open.keys()),
    photoIds: new Set([...open].filter(([, c]) => c.showsPhoto).map(([id]) => id)),
    trades: new Map(read.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))),
    problem: failed ? wordsOf(failed.reason) : null,
    isKnown: true,
  };
}

/**
 * Looks again by itself while the page is open; `look` does it at once, after the mentor
 * changed something.
 */
export function useMembers(classes: MentorClass[]) {
  const me = useAccount()?.id;
  const signedIn = me !== undefined;
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  /** The number of the newest look, so a slow older answer can't replace a newer one. */
  const newest = useRef(0);

  const look = useCallback(async () => {
    if (!me || classes.length === 0) return;
    const mine = ++newest.current;
    try {
      const found = await load(classes, me);
      // A class that couldn't be read this time keeps the trades already on screen.
      if (mine === newest.current)
        setLoaded((was) => ({ ...found, trades: new Map([...was.trades, ...found.trades]) }));
    } catch (e) {
      // Keep whoever is on screen: no connection doesn't mean no students.
      if (mine === newest.current) setLoaded((now) => ({ ...now, problem: wordsOf(e) }));
    }
  }, [me, classes]);
  useLookAgain(look, LOOK_AGAIN_MS);

  /** Only this class: each class is asked about by itself. */
  const sharePhoto = async (classId: string, show: boolean) => {
    try {
      await showPhoto(classId, show);
      await look();
    } catch (e) {
      setLoaded((was) => ({ ...was, problem: wordsOf(e) }));
    }
  };
  return { ...(signedIn ? loaded : NOTHING), signedIn, look, sharePhoto };
}
