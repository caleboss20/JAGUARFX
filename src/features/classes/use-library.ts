"use client";
/** The mentor's saved assignments, shared by all their classes. See task-library.ts. */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import type { Assignment } from "./class-rules";
import { deviceTimeZone } from "./class-time";
import { LIBRARY_SIZE, readLibrary, templateOf, type TaskTemplate } from "./task-library";

const LIBRARY_KEY = "jaguar-class-library";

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
