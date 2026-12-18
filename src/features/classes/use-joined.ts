"use client";
/**
 * The classes this person is a student in. It decides what the Class page shows
 * them (their own student page, not the mentor's), so it also says whether it
 * knows the answer yet: guessing would flash the wrong page.
 */
import { useCallback, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import { joinedClasses, leaveClass, wordsOf } from "./class-server";
import type { JoinedClass } from "./joining";
import { useLookAgain } from "./use-look-again";

/** While a mentor still has to answer, look this often. Otherwise once is enough. */
const LOOK_AGAIN_MS = 20_000;

export function useJoined() {
  const account = useAccount();
  const signedIn = !!account;
  /** null until the first answer. */
  const [found, setFound] = useState<JoinedClass[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const look = useCallback(async () => {
    if (!signedIn) return;
    try {
      setFound(await joinedClasses());
      setProblem(null);
    } catch (e) {
      setProblem(wordsOf(e)); // and keep the classes already on screen
    }
  }, [signedIn]);
  useLookAgain(look, found?.some((c) => c.status === "waiting") ? LOOK_AGAIN_MS : null);

  const leave = async (classId: string) => {
    try {
      await leaveClass(classId);
      await look();
    } catch (e) {
      setProblem(wordsOf(e));
    }
  };
  return {
    joined: (signedIn && found) || [],
    /** Nobody signed in has joined nothing: that is known too. */
    isKnown: account === null || found !== null,
    problem,
    leave,
    myName: account?.name ?? "",
  };
}
