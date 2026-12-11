import { describe, expect, it } from "vitest";
import { dayKey } from "@/features/journal/journal-stats";
import { firstName, hypeLine, shouldHype } from "./hype";

const now = new Date(2026, 11, 11, 8, 0).getTime();
const DAY = 86_400_000;

describe("the morning hype", () => {
  it("shows once a day, only on a streak, never when switched off", () => {
    expect(shouldHype({ streak: 3, now, seen: "", off: false })).toBe(true);
    expect(shouldHype({ streak: 1, now, seen: "", off: false })).toBe(false);
    expect(shouldHype({ streak: 3, now, seen: dayKey(now), off: false })).toBe(false);
    expect(shouldHype({ streak: 3, now, seen: dayKey(now - DAY), off: false })).toBe(true);
    expect(shouldHype({ streak: 30, now, seen: "", off: true })).toBe(false);
  });

  it("uses your first name and the days", () => {
    const line = hypeLine("Caleb Mensah", 4, now);
    expect(line).toContain("Caleb");
    expect(line).not.toContain("Mensah");
  });

  it("keeps the same line all day and grows with the streak", () => {
    expect(hypeLine("Caleb", 6, now)).toBe(hypeLine("Caleb", 6, now + 3 * 3_600_000));
    const days = (d: number) =>
      new Set(Array.from({ length: 20 }, (_, i) => hypeLine("A", d, now + i * DAY)));
    for (const d of [2, 5, 10, 30, 400]) expect(days(d).size).toBeGreaterThan(1);
    expect([...days(30)].every((l) => /\b30\b/.test(l))).toBe(true);
  });

  it("never prints an email or an empty name", () => {
    expect(firstName("caleb@example.com")).toBe("trader");
    expect(firstName("  ")).toBe("trader");
    expect(firstName(undefined)).toBe("trader");
  });
});
