"use client";
/** The mentor's draft assignments, for all their classes. See task-drafts.ts. */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { readDrafts, withDraft, withoutDraft, type DraftForm, type TaskDraft } from "./task-drafts";

const DRAFTS_KEY = "jaguar-class-drafts";

export function useDrafts() {
  const [raw, setRaw] = useLocalPref<string>(DRAFTS_KEY, "");
  const drafts = useMemo(() => readDrafts(raw), [raw]);
  const write = (next: TaskDraft[]) => setRaw(JSON.stringify(next));
  return {
    drafts,
    /** Saves the form as a draft and gives its id, the same one again when it was a draft already. */
    keep: (classId: string, form: DraftForm, id?: string): string => {
      const draftId = id ?? crypto.randomUUID();
      write(withDraft(drafts, { id: draftId, classId, savedAt: Date.now(), form }));
      return draftId;
    },
    remove: (id: string) => write(withoutDraft(drafts, id)),
  };
}
