import { describe, expect, it } from "vitest";
import { draftProblem, EMPTY_DRAFT, MOST, tidyDraft } from "../../shared/posts/post";
import { READY_POSTS } from "../../shared/posts/ready-posts";
import { isOnShelf, putOnShelf, readShelf, SHELF_SIZE, templateName } from "../post-shelf";

const draft = (title: string) => ({ ...EMPTY_DRAFT, title });

describe("the mentor's own post templates", () => {
  it("keeps the newest first, without the picture, and each only once", () => {
    let shelf = putOnShelf([], { ...draft("One "), picture: "UklGRg==" }, "1");
    shelf = putOnShelf(shelf, draft("Two"), "2");
    expect(shelf.map((t) => [t.draft.title, t.draft.picture])).toEqual([
      ["Two", null],
      ["One", null],
    ]);
    expect(putOnShelf(shelf, draft("One"), "3")).toBe(shelf);
    expect(isOnShelf(shelf, draft("Three"))).toBe(false);
    expect(readShelf(JSON.stringify(shelf))).toEqual(shelf);
  });
  it("keeps nothing empty, and not without end", () => {
    expect(putOnShelf([], EMPTY_DRAFT, "1")).toEqual([]);
    let shelf = readShelf("");
    for (let i = 0; i <= SHELF_SIZE; i++) shelf = putOnShelf(shelf, draft(`T${i}`), String(i));
    expect(shelf).toHaveLength(SHELF_SIZE);
  });
  it("reads a damaged save as what still makes sense", () => {
    for (const bad of ["{", "4", '[null,{"id":1},{"id":"a"},{"id":"a","draft":"x"}]'])
      expect(readShelf(bad)).toEqual([]);
  });
  it("has a name without a title", () => {
    expect(templateName({ ...EMPTY_DRAFT, words: "Good morning\nWait" })).toBe("Good morning");
  });
});

describe("Jaguar's templates", () => {
  it("can each be sent as they are", () => {
    for (const { draft: d } of READY_POSTS) {
      expect(draftProblem(d)).toBeNull();
      expect(tidyDraft(d).words.length).toBeLessThanOrEqual(MOST.words);
      expect(d.title.length).toBeLessThanOrEqual(MOST.title);
      expect(d.choices.every((c) => c.length <= MOST.choice)).toBe(true);
    }
    expect(new Set(READY_POSTS.map((r) => r.name)).size).toBe(READY_POSTS.length);
  });
});
