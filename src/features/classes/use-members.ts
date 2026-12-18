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
 *      change made offline still arrives
 *
 * A class the database has never seen is left alone: it goes there with its
 * first invite, and not before (class-page.tsx).
 */
import { useCallback, useRef, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import type { MentorClass } from "./class-rules";
import { allMembers, openClasses, saveClass, wordsOf } from "./class-server";
import { sameSettings, settingsOf, type Member } from "./joining";
import { useLookAgain } from "./use-look-again";

/** A student who just asked shows up within this long, without a reload. */
const LOOK_AGAIN_MS = 30_000;

type Loaded = {
  members: Member[];
  /** The classes the database knows: those that have had an invite. */
  openIds: Set<string>;
  /** What went wrong the last time, in words for the mentor. */
  problem: string | null;
  /** False until the first good answer. Until then an empty list means "not known yet". */
  isKnown: boolean;
};
const NOTHING: Loaded = { members: [], openIds: new Set(), problem: null, isKnown: false };

async function load(classes: MentorClass[]): Promise<Loaded> {
  const [open, members] = await Promise.all([openClasses(), allMembers()]);
  const changed = classes.filter(
    (c) => open.has(c.id) && !sameSettings(open.get(c.id), settingsOf(c)),
  );
  // Each on its own: one class that can't be saved mustn't hide the students of the others.
  const sent = await Promise.allSettled(changed.map(saveClass));
  const failed = sent.find((s) => s.status === "rejected");
  return {
    // A mentor can also be a student elsewhere, and can read that row of their own. It isn't
    // one of their students.
    members: members.filter((m) => open.has(m.classId)),
    openIds: new Set(open.keys()),
    problem: failed ? wordsOf(failed.reason) : null,
    isKnown: true,
  };
}

export function useMembers(classes: MentorClass[]) {
  const signedIn = !!useAccount();
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  /** The number of the newest look, so a slow older answer can't replace a newer one. */
  const newest = useRef(0);

  const look = useCallback(async () => {
    if (!signedIn || classes.length === 0) return;
    const mine = ++newest.current;
    try {
      const found = await load(classes);
      if (mine === newest.current) setLoaded(found);
    } catch (e) {
      // Keep whoever is on screen: no connection doesn't mean no students.
      if (mine === newest.current) setLoaded((now) => ({ ...now, problem: wordsOf(e) }));
    }
  }, [signedIn, classes]);
  useLookAgain(look, LOOK_AGAIN_MS);

  return { ...(signedIn ? loaded : NOTHING), signedIn, look };
}
