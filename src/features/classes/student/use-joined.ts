"use client";
/**
 * The classes this person is a student in, each with its assignments and their
 * own trades for it. It decides what the Class page shows them (their own student
 * page, not the mentor's), so it also says whether it knows the answer yet:
 * guessing would flash the wrong page. The order form uses it too (class-desk.tsx).
 */
import { useCallback, useEffect, useState } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { useAccount } from "@/features/auth/auth-store";
import type { Assignment } from "../shared/rules/class-rules";
import {
  allMembers,
  joinedClasses,
  leaveClass,
  showPhoto,
  tasksOf,
  tradesOf,
  wordsOf,
} from "../shared/server/class-server";
import type { JoinedClass, Member } from "../shared/server/joining";
import type { StudentTrade } from "../shared/rules/trade-rules";
import { useLookAgain } from "../shared/server/use-look-again";

/**
 * True once this person is in a class or waiting for one, so the sidebar can show
 * Class in its main list (platform-nav.tsx) without asking the database on every page.
 */
export const IN_A_CLASS_KEY = "jaguar-class-member";

/** While a mentor still has to answer, look this often. */
const WAITING_MS = 20_000;
/** Inside a class: new assignments, levels, and what Jaguar's record says about a trade. */
const INSIDE_MS = 60_000;

/** A joined class with everything its student page shows. */
export type LearningClass = JoinedClass & {
  tasks: Assignment[];
  /** Their finished trades for this class. */
  trades: StudentTrade[];
  placed: Member["placed"];
  /** Does the mentor see their photo? */
  myPhoto?: string;
};

/** One look: the classes, then what each one holds for this student. */
async function load(me: string): Promise<LearningClass[]> {
  const [joined, rows] = await Promise.all([joinedClasses(), allMembers()]);
  return Promise.all(
    joined.map(async (c): Promise<LearningClass> => {
      const mine = rows.find((m) => m.classId === c.id && m.id === me);
      // Only someone inside may read these; while waiting there is nothing to ask for.
      const [tasks, trades] =
        c.status === "in"
          ? await Promise.all([tasksOf(c.id, c.settings.timeZone), tradesOf(me, c.id)])
          : [[], []];
      return {
        ...c,
        tasks,
        trades: trades.flatMap((t) => t.trade ?? []),
        placed: mine?.placed ?? null,
        myPhoto: mine?.photo,
      };
    }),
  );
}

/** @param isWanted false asks nothing: the order form only needs this on a class account. */
export function useJoined(isWanted = true) {
  const account = useAccount();
  const me = isWanted ? account?.id : undefined;
  /** null until the first answer. `of` is whose it is. */
  const [found, setFound] = useState<{ of: string; classes: LearningClass[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const classes = found && found.of === me ? found.classes : null;

  const look = useCallback(async () => {
    if (!me) return;
    try {
      setFound({ of: me, classes: await load(me) });
      setProblem(null);
    } catch (e) {
      setProblem(wordsOf(e)); // and keep the classes already on screen
    }
  }, [me]);
  const [, setInAClass] = useLocalPref<boolean>(IN_A_CLASS_KEY, false);
  const count = classes?.length;
  // Only once the answer is known: a guess would move the sidebar about.
  useEffect(() => {
    if (count !== undefined) setInAClass(count > 0);
  }, [count, setInAClass]);
  const has = (status: JoinedClass["status"]) => classes?.some((c) => c.status === status);
  useLookAgain(look, has("waiting") ? WAITING_MS : has("in") ? INSIDE_MS : null);

  const andLook = async (change: Promise<unknown>) => {
    try {
      await change;
      await look();
    } catch (e) {
      setProblem(wordsOf(e));
    }
  };
  return {
    joined: classes ?? [],
    /** Nobody signed in has joined nothing: that is known too. */
    isKnown: account === null || classes !== null,
    problem,
    look,
    leave: (classId: string) => andLook(leaveClass(classId)),
    sharePhoto: (classId: string, show: boolean) => andLook(showPhoto(classId, show)),
    myName: account?.name ?? "",
    myId: account?.id ?? "",
  };
}
