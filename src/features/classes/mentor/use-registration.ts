"use client";
/** This person's registration as a mentor: undefined until it is known, null without one. */
import { useCallback, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import { myRegistration, wordsOf } from "../shared/server/class-server";
import type { MentorMe } from "../shared/server/mentors";
import { useLookAgain } from "../shared/server/use-look-again";

/** @param isWanted false asks nothing: the example class needs no registration. */
export function useRegistration(isWanted = true) {
  const account = useAccount();
  const me = isWanted ? account?.id : undefined;
  const [found, setFound] = useState<{ of: string; mentor: MentorMe | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const look = useCallback(async () => {
    if (!me) return;
    try {
      setFound({ of: me, mentor: await myRegistration() });
      setProblem(null);
    } catch (e) {
      setProblem(wordsOf(e));
    }
  }, [me]);
  useLookAgain(look, null);
  return { mentor: found && found.of === me ? found.mentor : undefined, problem, look };
}
