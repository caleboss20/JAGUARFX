import { describe, expect, it } from "vitest";
import { ALERT_RULES, alertText, cspNoise, emptyMemory, recordEvent } from "./security-alerts";

describe("security alerts", () => {
  it("alerts only once events pile up, then waits out the cooldown", () => {
    const rule = ALERT_RULES["watch-secret"];
    let m = emptyMemory();
    const alerts: number[] = [];
    for (let i = 0; i < rule.threshold * 3; i++) {
      const r = recordEvent(m, "watch-secret", 1_000 + i);
      m = r.memory;
      if (r.alert) alerts.push(i);
    }
    expect(alerts).toEqual([rule.threshold - 1]);
    const later = recordEvent(m, "watch-secret", 1_000 + rule.cooldownMs + 1);
    // The old events left the window, so one new event isn't enough.
    expect(later.alert).toBeUndefined();
  });

  it("forgets events older than the window", () => {
    const rule = ALERT_RULES["rate-limit"];
    let m = emptyMemory();
    for (let i = 0; i < rule.threshold - 1; i++) m = recordEvent(m, "rate-limit", i).memory;
    expect(recordEvent(m, "rate-limit", rule.windowMs + 10).alert).toBeUndefined();
  });

  it("never alerts for a mismatched record (log only)", () => {
    let m = emptyMemory();
    for (let i = 0; i < 100; i++) {
      const r = recordEvent(m, "verify-mismatch", i);
      expect(r.alert).toBeUndefined();
      m = r.memory;
    }
  });

  it("says how many and what to do", () => {
    const t = alertText("watch-secret", 5, 600_000);
    expect(t.body).toContain("5 times in the last 10 minutes");
  });

  it("treats browser extensions' code as noise", () => {
    expect(cspNoise("chrome-extension://abc/x.js", "")).toBe(true);
    expect(cspNoise("https://evil.example/x.js", "")).toBe(false);
  });
});
