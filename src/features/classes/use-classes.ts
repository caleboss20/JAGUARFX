"use client";
/**
 * The mentor's own classes, saved as one value (`jaguar-classes`). For now
 * they live with the rest of the mentor's data; when students can join, the
 * class, its code and its members move to their own database tables.
 */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  makeCode,
  readClasses,
  type AssignmentDraft,
  type ClassDraft,
  type MentorClass,
} from "./class-rules";

export const CLASSES_KEY = "jaguar-classes";

export function useClasses() {
  const [raw, setRaw] = useLocalPref<string>(CLASSES_KEY, "");
  const classes = useMemo(() => readClasses(raw), [raw]);
  const save = (next: MentorClass[]) => setRaw(JSON.stringify(next));
  return {
    classes,
    create: (d: ClassDraft) =>
      save([
        {
          ...d,
          name: d.name.trim(),
          id: crypto.randomUUID(),
          code: makeCode(crypto.getRandomValues(new Uint8Array(8))),
          createdAt: Date.now(),
          assignments: [],
        },
        ...classes,
      ]),
    assign: (classId: string, d: AssignmentDraft) =>
      save(
        classes.map((c) =>
          c.id === classId
            ? {
                ...c,
                assignments: [
                  { ...d, title: d.title.trim(), id: crypto.randomUUID(), createdAt: Date.now() },
                  ...c.assignments,
                ],
              }
            : c,
        ),
      ),
  };
}
