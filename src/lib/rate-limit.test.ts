import { describe, expect, it } from "vitest";
import { callerOf, createRateLimit, tooMany } from "./rate-limit";

describe("rate limit", () => {
  it("allows up to the limit in a window, then refuses until it resets", () => {
    const allow = createRateLimit(3, 60_000);
    expect([1, 2, 3].map(() => allow("a", 0))).toEqual([true, true, true]);
    expect(allow("a", 1000)).toBe(false);
    expect(allow("b", 1000)).toBe(true); // someone else isn't affected
    expect(allow("a", 60_000)).toBe(true); // a new window
  });

  it("reads the visitor's address, first one in the chain", () => {
    const r = new Request("https://x.test", {
      headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" },
    });
    expect(callerOf(r)).toBe("1.2.3.4");
    expect(callerOf(new Request("https://x.test"))).toBe("unknown");
  });

  it("answers 429 with when to try again", () => {
    const r = tooMany(30);
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).toBe("30");
  });
});
