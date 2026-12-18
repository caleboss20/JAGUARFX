"use client";
/**
 * The mentor's own classes, saved as one value (`jaguar-classes`) with the rest
 * of their data. Once a class has an invite, the database also keeps its
 * settings and its students (use-members.ts). The link and code are kept apart,
 * on this device only (invites.ts).
 */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  type Assignment,
  type AssignmentDraft,
  type ClassDraft,
  type MentorClass,
} from "../shared/rules/class-rules";
import { cleanText } from "../shared/rules/class-text";
import { deviceTimeZone } from "../shared/rules/class-time";
import { undoMove } from "../shared/rules/levels";
import { readClasses } from "../shared/rules/read-classes";
import { newestFirst, startingOn } from "../shared/rules/task-dates";

/** Part of the mentor's data, so it is backed up and copied to their other devices. */
export const CLASSES_KEY = "jaguar-classes";

/**
 * Drafts from the form, as saved assignments. The id is made here, once, and the database
 * keeps the same one.
 */
const made = (drafts: AssignmentDraft[]): Assignment[] =>
  drafts.map((d) => ({
    ...d,
    title: cleanText(d.title),
    id: crypto.randomUUID(),
    createdAt: Date.now(),
  }));

/** The saved classes, and the only functions that change them. */
export function useClasses() {
  const [raw, setRaw] = useLocalPref<string>(CLASSES_KEY, "");
  const classes = useMemo(() => readClasses(raw, deviceTimeZone()), [raw]);
  const save = (next: MentorClass[]) => setRaw(JSON.stringify(next));
  const change = (id: string, how: (c: MentorClass) => MentorClass) =>
    save(classes.map((c) => (c.id === id ? how(c) : c)));
  return {
    classes,
    /** Gives back the new class's id, to open it. */
    create: (d: ClassDraft): string => {
      const id = crypto.randomUUID();
      save([{ ...d, id, createdAt: Date.now(), assignments: [], moves: [] }, ...classes]);
      return id;
    },
    update: (id: string, d: ClassDraft) => change(id, (c) => ({ ...c, ...d })),
    /**
     * An assignment carries its own rules, so changing the class later never
     * turns a trade that was fine when it was made into a mistake.
     */
    assign: (id: string, drafts: AssignmentDraft[]) =>
      change(id, (c) => ({ ...c, assignments: newestFirst([...made(drafts), ...c.assignments]) })),
    /** Only before it starts: after that, students' trades belong to it. */
    cancelTask: (id: string, taskId: string) =>
      change(id, (c) => ({
        ...c,
        assignments: c.assignments.filter((a) => a.id !== taskId || a.startsAt <= Date.now()),
      })),
    /** Puts a student on a level; null is "finished them all". */
    moveStudent: (id: string, studentId: string, to: string | null) =>
      change(id, (c) => ({ ...c, moves: [...c.moves, { studentId, to, at: Date.now() }] })),
    undoMove: (id: string, studentId: string) =>
      change(id, (c) => ({ ...c, moves: undoMove(c.moves, studentId) })),
    /** The same class for a new group: its own invite, no students. Gives back its id. */
    copy: (cls: MentorClass, name: string, firstDay: string): string => {
      const id = crypto.randomUUID();
      const assignments = newestFirst(made(startingOn(cls.assignments, firstDay)));
      save([{ ...cls, name, id, createdAt: Date.now(), assignments, moves: [] }, ...classes]);
      return id;
    },
  };
}
