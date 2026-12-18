"use client";
/**
 * The mentor's own classes, saved as one value (`jaguar-classes`). For now
 * they live with the rest of the mentor's data; when students can join, the
 * class, its code and its members move to their own database tables.
 */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { makeCode, type AssignmentDraft, type ClassDraft, type MentorClass } from "./class-rules";
import { cleanText } from "./class-text";
import { deviceTimeZone } from "./class-time";
import { readClasses } from "./read-classes";

export const CLASSES_KEY = "jaguar-classes";

/** A code from the browser's secure random source, so it can't be guessed from the last one. */
const newCode = () => ({
  code: makeCode(crypto.getRandomValues(new Uint8Array(8))),
  codeMadeAt: Date.now(),
});

export function useClasses() {
  const [raw, setRaw] = useLocalPref<string>(CLASSES_KEY, "");
  const classes = useMemo(() => readClasses(raw, deviceTimeZone()), [raw]);
  const save = (next: MentorClass[]) => setRaw(JSON.stringify(next));
  const change = (id: string, how: (c: MentorClass) => MentorClass) =>
    save(classes.map((c) => (c.id === id ? how(c) : c)));
  return {
    classes,
    create: (d: ClassDraft) =>
      save([
        { ...d, ...newCode(), id: crypto.randomUUID(), createdAt: Date.now(), assignments: [] },
        ...classes,
      ]),
    update: (id: string, d: ClassDraft) => change(id, (c) => ({ ...c, ...d })),
    /** For a link that reached the wrong people: the old code stops, students inside stay. */
    renewCode: (id: string) => change(id, (c) => ({ ...c, ...newCode() })),
    /**
     * The day limits are copied into the assignment, so changing the class
     * later never turns a trade that was fine when it was made into a mistake.
     */
    assign: (id: string, d: AssignmentDraft) =>
      change(id, (c) => ({
        ...c,
        assignments: [
          {
            ...d,
            title: cleanText(d.title),
            maxTradesPerDay: c.maxTradesPerDay,
            maxDailyLossPct: c.maxDailyLossPct,
            timeZone: c.timeZone,
            id: crypto.randomUUID(),
            createdAt: Date.now(),
          },
          ...c.assignments,
        ],
      })),
  };
}
