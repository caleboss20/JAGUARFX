import { describe, expect, it } from "vitest";
import {
  cleanWords,
  openQuestions,
  putReplies,
  readReviews,
  unanswered,
  wordsProblem,
} from "../talk";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 19, 9, minute)).toISOString();
const row = (id: string, minute: number, more: object = {}) => ({
  id,
  trade: "t1",
  words: `Words ${id}`,
  made_at: at(minute),
  removed: false,
  seen_at: null,
  answer: null,
  ...more,
});
const talk = (rows: object[]) => ({ replies: putReplies([], rows), reviewed: new Map() });

describe("replies on trades", () => {
  it("puts news on top of what is known, oldest first", () => {
    const first = putReplies([], [row("b", 2), row("a", 1)]);
    expect(first.map((r) => r.id)).toEqual(["a", "b"]);
    const next = putReplies(first, [row("a", 1, { seen_at: at(5), answer: "got it" })]);
    expect(next.map((r) => r.answer)).toEqual(["got it", null]);
  });
  it("drops one that was taken back, and skips odd rows", () => {
    const first = putReplies([], [row("a", 1), { id: 4 }, null, row("c", 3, { made_at: "soon" })]);
    expect(first.map((r) => r.id)).toEqual(["a"]);
    expect(putReplies(first, [row("a", 1, { removed: true, words: "" })])).toEqual([]);
  });
  it("reads a spot only when it has both its moment and a real price", () => {
    const spotOf = (more: object) => talk([row("a", 1, more)]).replies[0].spot;
    expect(spotOf({ spot_at: at(0), spot_price: 1.1 })).toEqual({
      at: Date.parse(at(0)),
      price: 1.1,
    });
    for (const bad of [
      {},
      { spot_at: at(0), spot_price: null },
      { spot_at: null, spot_price: 1.1 },
      { spot_at: "soon", spot_price: 1.1 },
      { spot_at: at(0), spot_price: -1 },
      { spot_at: at(0), spot_price: "1.1" },
    ])
      expect(spotOf(bad)).toBeNull();
  });
  it("reads an answer it doesn't know as none", () => {
    expect(talk([row("a", 1, { answer: "call me" })]).replies[0].answer).toBeNull();
  });
  it("shows the student what is still to answer, newest first", () => {
    const rows = [row("a", 1), row("b", 2, { answer: "got it" }), row("c", 3)];
    expect(unanswered(talk(rows)).map((r) => r.id)).toEqual(["c", "a"]);
  });
  it("keeps a question until the mentor writes on that trade again", () => {
    const asked = row("a", 1, { seen_at: at(5), answer: "question" });
    expect(openQuestions(talk([asked]))).toHaveLength(1);
    expect(openQuestions(talk([asked, row("b", 6, { trade: "t2" })]))).toHaveLength(1);
    // Written before the student asked: that isn't an answer to it.
    expect(openQuestions(talk([asked, row("b", 3)]))).toHaveLength(1);
    expect(openQuestions(talk([asked, row("b", 6)]))).toHaveLength(0);
  });
  it("reads which trades were seen", () => {
    const seen = readReviews([{ trade: "t1", reviewed_at: at(1) }, { trade: "t2" }]);
    expect([...seen.keys()]).toEqual(["t1"]);
  });
  it("keeps line breaks and refuses web addresses, nothing and too much", () => {
    expect(cleanWords("  One \r\n two\u202E  ")).toBe("One\ntwo");
    expect(wordsProblem("Wait for the close.")).toBeNull();
    expect(wordsProblem(" \n ")).toBeTruthy();
    expect(wordsProblem("see evil.com")).toBeTruthy();
    expect(wordsProblem("x".repeat(1001))).toBeTruthy();
  });
});
