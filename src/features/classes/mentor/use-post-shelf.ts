"use client";
/** The mentor's own post templates, shared by all their classes. See post-shelf.ts. */
import { useMemo } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import type { PostDraft } from "../shared/posts/post";
import { putOnShelf, readShelf, SHELF_SIZE, type PostTemplate } from "./post-shelf";

const SHELF_KEY = "jaguar-class-post-templates";

export function usePostShelf() {
  const [raw, setRaw] = useLocalPref<string>(SHELF_KEY, "");
  const shelf = useMemo(() => readShelf(raw), [raw]);
  const save = (next: PostTemplate[]) => setRaw(JSON.stringify(next));
  return {
    shelf,
    isFull: shelf.length >= SHELF_SIZE,
    keep: (draft: PostDraft) => save(putOnShelf(shelf, draft, crypto.randomUUID())),
    remove: (id: string) => save(shelf.filter((t) => t.id !== id)),
  };
}
