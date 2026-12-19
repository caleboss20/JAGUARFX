"use client";
/**
 * The corrected charts of one class this person may see, kept fresh while the page is open.
 * With `sample` it is the example class and nothing is asked.
 */
import { useCallback, useState } from "react";
import type { FixRow } from "../fixes/fix";
import { wordsOf } from "./class-server";
import { fixesOf, removeFix } from "./fixes-server";
import { useLookAgain } from "./use-look-again";

const LOOK_AGAIN_MS = 20_000;
const NONE: FixRow[] = [];

/** Keep `sample` stable; give the component a key with the class. */
export function useFixes(classId: string, sample?: FixRow[]) {
  const [rows, setRows] = useState<FixRow[]>(sample ?? NONE);
  const [problem, setProblem] = useState<string | null>(null);
  const isExample = !!sample;
  const look = useCallback(async () => {
    if (isExample) return;
    try {
      setRows(await fixesOf(classId));
      setProblem(null);
    } catch (e) {
      setProblem(wordsOf(e)); // and keep what is on screen
    }
  }, [classId, isExample]);
  useLookAgain(look, isExample ? null : LOOK_AGAIN_MS);
  return {
    rows,
    problem,
    takeBack: async (id: string) => {
      if (isExample) return setRows((was) => was.filter((r) => r.id !== id));
      try {
        await removeFix(id);
        await look();
      } catch (e) {
        setProblem(wordsOf(e));
      }
    },
  };
}
