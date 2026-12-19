import { describe, expect, it } from "vitest";
import {
  byMonth,
  draftOf,
  draftProblem,
  EMPTY_DRAFT,
  endOfMonth,
  FLYER_ARTS,
  FLYER_STYLES,
  flyerName,
  EVERYTHING,
  isForLater,
  MOST,
  monthName,
  pickPosts,
  pictureSource,
  previewOf,
  readAnswers,
  readDraft,
  readFlyer,
  readPosts,
  readShelves,
  shelvesOf,
  tidyDraft,
} from "../post";

const row = (id: string, more: object = {}) => ({
  id,
  title: "Trade the close",
  words: "Wicks trap you.",
  topic: null,
  style: null,
  lines: [],
  choices: [],
  has_picture: false,
  shows_at: "2026-03-10T09:00:00Z",
  seen: null,
  filled: null,
  tapped: null,
  my_seen_at: null,
  my_kept_at: null,
  my_choice: null,
  my_page: null,
  ...more,
});

describe("reading posts", () => {
  it("reads a student's and a mentor's row", () => {
    const [mine, theirs] = readPosts([
      row("a", { choices: ["Yes", "No"], my_choice: 1, my_kept_at: "2026-03-11T09:00:00Z" }),
      row("b", { choices: ["Yes", "No"], seen: 4, filled: 1, tapped: [3] }),
    ]);
    expect(mine.mine).toEqual({ seen: false, kept: true, choice: 1, page: null });
    expect(mine.counts).toBeNull();
    expect(theirs.counts).toEqual({ seen: 4, filled: 1, tapped: [3, 0] });
  });
  it("skips odd rows, and reads odd values as nothing", () => {
    expect(readPosts([null, { id: 4 }, row("x", { shows_at: "soon" })])).toEqual([]);
    expect(readPosts("no")).toEqual([]);
    const [odd] = readPosts([
      row("a", { style: "url(x)", lines: "x", choices: [1, "Yes"], my_choice: 7, my_page: [1] }),
    ]);
    expect([odd.style, odd.lines, odd.choices, odd.mine.choice, odd.mine.page]).toEqual([
      null,
      [],
      ["Yes"],
      null,
      [""],
    ]);
  });
  it("reads the shelves, the newest month first", () => {
    const shelves = readShelves({
      months: { "2026-03": 2, "2026-11": 1, x: 4 },
      topics: 3,
      kept: 1,
    });
    expect(shelves).toEqual({
      months: [
        ["2026-11", 1],
        ["2026-03", 2],
      ],
      topics: [],
      kept: 1,
    });
  });
  it("knows a post for later from one just sent, even when this clock is a bit behind", () => {
    const [post] = readPosts([row("a")]);
    expect(isForLater(post, post.showsAt - 5_000)).toBe(false);
    expect(isForLater(post, post.showsAt - 3_600_000)).toBe(true);
  });
  it("keeps a flyer as one name the database takes, and reads it back", () => {
    for (const style of FLYER_STYLES)
      for (const art of [null, ...FLYER_ARTS]) {
        const name = flyerName({ style, art });
        expect(name).toMatch(/^[a-z]{1,20}$/);
        expect(readFlyer(name)).toEqual({ style, art });
      }
    expect(flyerName({ style: null, art: null })).toBeNull();
    // A drawing from a newer Jaguar: the flyer still shows, without it.
    expect(readFlyer("inkrocket")).toEqual({ style: "ink", art: null });
    for (const bad of [null, 4, "rocket", ""])
      expect(readFlyer(bad)).toEqual({ style: null, art: null });
  });
  it("reads what students answered", () => {
    expect(readAnswers([{ student: "s", choice: 0, filled: ["a"] }, {}])).toEqual([
      { student: "s", choice: 0, page: ["a"] },
    ]);
  });
});

describe("finding posts", () => {
  const posts = readPosts([
    row("april", {
      title: "Risk",
      words: "Small.",
      topic: "Mindset",
      shows_at: "2026-04-01T00:00:00Z",
    }),
    row("march", { my_kept_at: "2026-04-01T00:00:00Z", shows_at: "2026-03-31T23:59:59Z" }),
  ]);
  const ids = (looking: object) => pickPosts(posts, { ...EVERYTHING, ...looking }).map((p) => p.id);
  it("searches by the start of words, month, topic and saved, together", () => {
    expect(ids({})).toEqual(["april", "march"]);
    expect(ids({ find: "WICK clo" })).toEqual(["march"]);
    expect(ids({ find: "wick risk" })).toEqual([]);
    expect(ids({ month: "2026-03" })).toEqual(["march"]);
    expect(ids({ topic: "Mindset" })).toEqual(["april"]);
    expect(ids({ kept: true, topic: "Mindset" })).toEqual([]);
  });
  it("puts each post in one month, and counts the shelves the same way", () => {
    expect(byMonth(posts).map(([m, p]) => [m, p.length])).toEqual([
      ["2026-04", 1],
      ["2026-03", 1],
    ]);
    expect(shelvesOf(posts).months.map(([m]) => m)).toEqual(["2026-04", "2026-03"]);
    expect(endOfMonth("2026-12")).toBe(Date.UTC(2027, 0, 1));
    expect(monthName("2026-03")).toBe("March 2026");
  });
});

describe("writing a post", () => {
  const draft = (more: object) => ({ ...EMPTY_DRAFT, ...more });
  it("is fine with any one block", () => {
    for (const one of [
      { title: "Hi" },
      { words: "Hi 🔥" },
      { picture: "UklGRg==" },
      { lines: [{ label: "Risk", hint: "" }] },
    ])
      expect(draftProblem(draft(one))).toBeNull();
  });
  it("says what is wrong", () => {
    for (const bad of [
      {},
      { choices: ["Yes"] },
      { title: " ", lines: [{ label: " ", hint: "x" }] },
      { words: "join evil.com" },
      { title: "x", choices: ["Yes", "Yes "] },
      { title: "x", lines: [{ label: "Risk", hint: "www.evil" }] },
      { words: "x", style: "amber" },
      { words: "x".repeat(MOST.words + 1) },
    ])
      expect(draftProblem(draft(bad))).toBeTruthy();
  });
  it("drops empty lines and buttons, and previews what is sent", () => {
    const d = draft({
      title: " Plan ",
      lines: [
        { label: "Risk", hint: "1%" },
        { label: "", hint: "" },
      ],
      choices: ["", "Done"],
    });
    expect(tidyDraft(d)).toMatchObject({
      title: "Plan",
      lines: [{ label: "Risk" }],
      choices: ["Done"],
    });
    const post = previewOf(d, 5);
    expect([post.topic, post.hasPicture, post.showsAt]).toEqual([null, false, 5]);
    expect(draftOf(post)).toEqual(tidyDraft(d));
  });
  it("brings back a half-written post, whatever was saved", () => {
    const d = draft({ title: "Pl", choices: ["", "x"], lines: [{ label: "", hint: "" }] });
    expect(readDraft(JSON.stringify(d))).toEqual(d);
    for (const bad of ["", "{", "[1]", '{"lines":4,"choices":{},"style":"x"}'])
      expect(readDraft(bad)).toEqual(EMPTY_DRAFT);
  });
  it("shows only real JPEG and WebP pictures", () => {
    expect(pictureSource("/9j/4AAQ")).toBe("data:image/jpeg;base64,/9j/4AAQ");
    expect(pictureSource("UklGRabc")).toMatch(/^data:image\/webp/);
    for (const bad of [null, "PHN2Zz4=", '/9j/" onerror="x', "", 4])
      expect(pictureSource(bad)).toBeNull();
  });
});
