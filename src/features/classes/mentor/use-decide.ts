/**
 * Letting a student in, refusing them or removing them: one at a time, with
 * what went wrong in plain words. Used by the class page and the Students page.
 */
import { useState } from "react";
import { decide, wordsOf } from "../shared/server/class-server";
import type { Member } from "../shared/server/joining";

/** @param onChanged reads the list of students again */
export function useDecide(onChanged: () => Promise<void>) {
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The list is read again after every choice, so it always shows what the database has. */
  const choose = async (m: Member, letIn: boolean) => {
    setBusy(true);
    try {
      setFailed(await decide(m.classId, m.id, letIn));
      await onChanged();
    } catch (e) {
      setFailed(wordsOf(e));
    }
    setBusy(false);
  };
  return { failed, busy, choose };
}
