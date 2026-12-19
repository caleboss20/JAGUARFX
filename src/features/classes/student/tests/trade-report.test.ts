import { describe, expect, it } from "vitest";
import type { ClosedTrade, Position } from "@/features/trade/paper-engine";
import { afterAnswer, keepKnown, readSent, reportsFor } from "../trade-report";

const NOW = Date.UTC(2026, 11, 18, 12);
const DAY = 86_400_000;

describe("what still has to be told to the class", () => {
  const forClass = { classId: "c", taskId: "t", strategy: null, replies: [] };
  const open = { id: "a", forClass } as unknown as Position;
  const done = { id: "b", forClass, closedAt: NOW - 1000 } as unknown as ClosedTrade;
  const own = { id: "own", closedAt: NOW } as unknown as ClosedTrade;
  const accounts = [
    { key: "jaguar-paper-v1:x", state: { positions: [open], closed: [done, own] } },
  ] as unknown as Parameters<typeof keepKnown>[1];
  const steps = (sent = {}) =>
    reportsFor(accounts, sent, NOW, () => false).map((r) => [r.trade.id, r.tellOpen, r.tellClose]);

  it("is every trade made for an assignment, and no other", () => {
    expect(steps()).toEqual([
      ["a", true, false],
      ["b", true, true],
    ]);
  });

  it("is only the end, once the opening was told", () => {
    const sent = { "jaguar-paper-v1:x a": "open", "jaguar-paper-v1:x b": "open" };
    expect(steps(sent)).toEqual([["b", false, true]]);
  });

  it("keeps a running trade back when the student chose so, but never a closed one", () => {
    const waiting = (id: string) =>
      reportsFor(accounts, {}, NOW, (classId) => classId === id).map((r) => r.trade.id);
    expect(waiting("c")).toEqual(["b"]);
    expect(waiting("another class")).toEqual(["a", "b"]);
  });

  it("is nothing after the end was told, or the class refused it", () => {
    const sent = { "jaguar-paper-v1:x a": "refused", "jaguar-paper-v1:x b": "closed" };
    expect(steps(sent)).toEqual([]);
  });

  it("is not a whole old history on a new device", () => {
    expect(reportsFor(accounts, {}, NOW + 31 * DAY, () => false).map((r) => r.trade.id)).toEqual([
      "a",
    ]);
  });

  it("forgets trades the accounts no longer have, and survives damaged data", () => {
    expect(keepKnown({ "jaguar-paper-v1:x a": "open", gone: "closed" }, accounts)).toEqual({
      "jaguar-paper-v1:x a": "open",
    });
    expect(readSent("{oops")).toEqual({});
    expect(readSent('{"a":"open","b":7}')).toEqual({ a: "open" });
  });

  it("tries again only when that can help", () => {
    expect(["ok", "clock", "late", null].map(afterAnswer)).toEqual([
      "done",
      "later",
      "refused",
      "refused",
    ]);
  });
});
