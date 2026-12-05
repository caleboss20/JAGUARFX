import { describe, expect, it } from "vitest";
import { callName, cashedOutTitle, cheerLine, parseQuotes, quoteFor } from "./win-greeting";

describe("win greeting", () => {
  it("uses what you chose, never a guess", () => {
    expect(cashedOutTitle(callName("bro", ""))).toBe("Bro, you cashed out");
    expect(cashedOutTitle(callName("name", " Ama "))).toBe("Ama, you cashed out");
    expect(cashedOutTitle(callName("plain", ""))).toBe("You cashed out");
    expect(cashedOutTitle("Bro", "buddy", 4.4)).toBe("Bro, you cashed out big time");
  });
  it("calm has no extra line; others are stable per trade", () => {
    const ctx = { reason: "take-profit", r: 2.5, streak: 1 };
    expect(cheerLine("Bro", "t1", ctx, "calm")).toBeUndefined();
    const a = cheerLine("Sis", "t1", ctx, "buddy");
    expect(a).toBe(cheerLine("Sis", "t1", ctx, "buddy"));
    expect(a).toContain("Sis");
    expect(cheerLine(undefined, "t2", ctx, "friend")).not.toContain("undefined");
  });
  it("reads your own quotes and only quotes in mentor / buddy", () => {
    expect(parseQuotes('"No one can trade for you." - Brad Goh\nStay patient')).toEqual([
      { text: "No one can trade for you.", by: "Brad Goh" },
      { text: "Stay patient", by: "" },
    ]);
    expect(quoteFor("ab", "calm", "")).toBeUndefined();
    expect(quoteFor("ab", "buddy", "Mine - Me")).toEqual({ text: "Mine", by: "Me" });
  });
});
