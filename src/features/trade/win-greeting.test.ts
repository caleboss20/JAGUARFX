import { describe, expect, it } from "vitest";
import { callName, cashedOutTitle, cheerLine } from "./win-greeting";

describe("win greeting", () => {
  it("uses what you chose, never a guess", () => {
    expect(cashedOutTitle(callName("bro", ""))).toBe("Bro, you cashed out");
    expect(cashedOutTitle(callName("name", " Ama "))).toBe("Ama, you cashed out");
    expect(cashedOutTitle(callName("name", ""))).toBe("You cashed out");
    expect(cashedOutTitle(callName("plain", ""))).toBe("You cashed out");
    expect(cashedOutTitle(callName("unset", ""))).toBe("You cashed out");
  });
  it("gives the same line for the same trade", () => {
    const a = cheerLine("Sis", "t1", { reason: "take-profit", r: 2.5 });
    expect(a).toBe(cheerLine("Sis", "t1", { reason: "take-profit", r: 2.5 }));
    expect(a).toContain("Sis");
  });
});
