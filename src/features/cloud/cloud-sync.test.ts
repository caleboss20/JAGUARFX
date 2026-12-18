import { describe, expect, it } from "vitest";
import {
  CONFLICT_PREFIX,
  fingerprint,
  pullDecision,
  pushDecision,
  syncable,
  TOUCH_PULL_GAP_MS,
  touchPullDue,
} from "./cloud-sync";

describe("cloud save: what a pull does", () => {
  it("brings in a change made elsewhere (another device or the watcher)", () => {
    const base = fingerprint("v1");
    expect(pullDecision("v1", "v2", base)).toBe("take");
  });
  it("never undoes a newer change made here that hasn't gone up yet", () => {
    const base = fingerprint("v1");
    expect(pullDecision("v2-local", "v1", base)).toBe("keep");
  });
  it("on a new device, the account's data comes in", () => {
    expect(pullDecision(null, "v1", undefined)).toBe("take");
    expect(pullDecision("guest stuff", "account stuff", undefined)).toBe("take");
  });
  it("both changed: your work here wins, but a trading account takes the watcher's closes", () => {
    expect(
      pullDecision("note typed here", "note from elsewhere", fingerprint("v1"), "jaguar-notes-v1"),
    ).toBe("keep");
    expect(pullDecision("v2-local", "v2-cloud", fingerprint("v1"), "jaguar-paper-v1")).toBe("take");
    expect(pullDecision("v2-local", "v2-cloud", fingerprint("v1"), "jaguar-paper-v1:wild")).toBe(
      "take",
    );
  });
  it("syncs data, not device settings or its own notes", () => {
    expect(syncable("jaguar-paper-v1")).toBe(true);
    expect(syncable("jaguar-theme")).toBe(false);
    expect(syncable("jaguar-sync-base")).toBe(false);
    expect(syncable("sb-abc-auth-token")).toBe(false);
  });
});

describe("cloud save: what a push does", () => {
  const base = fingerprint("v1");

  it("sends a change when nobody else changed the cloud copy", () => {
    expect(pushDecision("v2", "v1", base, "jaguar-notes")).toBe("push");
    expect(pushDecision("v2", null, base, "jaguar-notes")).toBe("push");
  });

  it("keeps the other device's version as a copy when both changed it", () => {
    expect(pushDecision("v2-here", "v2-there", base, "jaguar-notes")).toBe("keep-copy");
  });

  it("never overwrites a trading account changed elsewhere: it waits and pulls", () => {
    expect(pushDecision("v2-here", "v2-server", base, "jaguar-paper-v1")).toBe("wait");
  });

  it("lets the first sync on a new device go through the pull first", () => {
    expect(pushDecision("mine", "theirs", undefined, "jaguar-notes")).toBe("push");
  });

  it("doesn't copy the copies", () => {
    expect(pushDecision("a", "b", base, CONFLICT_PREFIX + "jaguar-notes")).toBe("push");
  });
});

describe("touchPullDue (a click or coming back checks at once)", () => {
  it("checks when the last check was at least the gap ago", () => {
    expect(touchPullDue(10_000, 10_000 - TOUCH_PULL_GAP_MS)).toBe(true);
    expect(touchPullDue(10_000, 0)).toBe(true);
  });
  it("a burst of clicks sends one check, not one each", () => {
    expect(touchPullDue(10_000, 10_000 - 500)).toBe(false);
  });
});
