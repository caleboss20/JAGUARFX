"use client";
/** The mentor's saved assignments, shared by all their classes. See task-library.ts. */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import type { Assignment } from "../shared/rules/class-rules";
import { deviceTimeZone } from "../shared/rules/class-time";
import { LIBRARY_SIZE, readLibrary, templateOf, type TaskTemplate } from "./task-library";

const LIBRARY_KEY = "jaguar-class-library";

/** The saved assignments, newest first, with a way to keep one and to remove one. */
export function useLibrary() {
  const [raw, setRaw] = useLocalPref<string>(LIBRARY_KEY, "");
  const library = useMemo(() => readLibrary(raw, deviceTimeZone()), [raw]);
  const save = (next: TaskTemplate[]) => setRaw(JSON.stringify(next));
  return {
    library,
    isFull: library.length >= LIBRARY_SIZE,
    keep: (task: Assignment) =>
      save([templateOf(task, crypto.randomUUID(), Date.now()), ...library]),
    remove: (id: string) => save(library.filter((t) => t.id !== id)),
  };
}
