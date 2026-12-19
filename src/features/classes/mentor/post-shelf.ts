/**
 * The mentor's own post templates: any post kept to start from again, in any class. Saved as
 * one value (`jaguar-class-post-templates`); see use-post-shelf.ts. A picture isn't kept: it is
 * too big for the browser's storage.
 */
import { asList, parseStored } from "@/lib/stored";
import { draftFrom, isEmptyDraft, tidyDraft, type PostDraft } from "../shared/posts/post";

export type PostTemplate = { id: string; draft: PostDraft };

/** Plenty for years of teaching, and an end to how much is saved. */
export const SHELF_SIZE = 60;

/** Saved templates that make sense, the newest first. */
export const readShelf = (raw: string): PostTemplate[] =>
  asList<Record<string, unknown>>(parseStored<unknown[]>(raw, []))
    .flatMap(({ id, draft }) => (typeof id === "string" ? [{ id, draft: draftFrom(draft) }] : []))
    .filter((t) => !isEmptyDraft(t.draft))
    .slice(0, SHELF_SIZE);

/** On top of the others; one that is there already isn't kept twice. */
export function putOnShelf(shelf: PostTemplate[], draft: PostDraft, id: string): PostTemplate[] {
  const kept = { ...tidyDraft(draft), picture: null };
  if (isEmptyDraft(kept) || isOnShelf(shelf, draft)) return shelf;
  return [{ id, draft: kept }, ...shelf].slice(0, SHELF_SIZE);
}

export const isOnShelf = (shelf: PostTemplate[], draft: PostDraft) => {
  const same = JSON.stringify({ ...tidyDraft(draft), picture: null });
  return shelf.some((t) => JSON.stringify(t.draft) === same);
};

/** Its title, or else its first words. */
export const templateName = ({ title, words, lines }: PostDraft) =>
  title || words.split("\n")[0] || lines[0]?.label || "Untitled";
