import { describe, expect, it } from "vitest";
import { markTold, nextOpen, sessionReminderDue } from "./session-reminders";

// Thursday 10 Dec 2026 (UTC). London opens at 07:00 UTC, New York at 12:00.
const at = (h: number, m = 0, day = 10) => Date.UTC(2026, 11, day, h, m);
const settings = { sessions: ["London" as const, "New York" as const], minutes: 10 };

describe("session reminders", () => {
  it("knows when a session opens next", () => {
    expect(nextOpen("London", at(6, 0))).toBe(at(7, 0));
    expect(nextOpen("London", at(8, 0))).toBe(at(7, 0, 11));
  });

  it("reminds within the minutes before the open, once a day", () => {
    expect(sessionReminderDue(settings, at(6, 40), {})).toBeNull();
    const due = sessionReminderDue(settings, at(6, 52), {});
    expect(due).toMatchObject({ session: "London", opensAt: at(7, 0), minutes: 8 });
    const told = markTold({}, "London", due!.opensAt);
    expect(sessionReminderDue(settings, at(6, 55), told)).toBeNull();
    // The next day it reminds again.
    expect(sessionReminderDue(settings, at(6, 55, 11), told)?.session).toBe("London");
  });

  it("only for the sessions you chose, and never at the weekend", () => {
    expect(sessionReminderDue({ ...settings, sessions: [] }, at(6, 55), {})).toBeNull();
    expect(sessionReminderDue({ ...settings, sessions: ["Asia"] }, at(6, 55), {})).toBeNull();
    // Saturday 12 Dec 2026.
    expect(sessionReminderDue(settings, at(6, 55, 12), {})).toBeNull();
  });
});
