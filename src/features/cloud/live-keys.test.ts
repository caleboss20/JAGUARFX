/** Taking pulled items in live, without a reload (live-keys.ts). */
import { describe, expect, it, vi } from "vitest";
import { applyLive, takeLive } from "./live-keys";

describe("applyLive", () => {
  it("hands each pulled key to the feature that owns it", () => {
    const apply = vi.fn();
    const stop = takeLive((k) => k.startsWith("jaguar-paper-v1"), apply);
    expect(applyLive(["jaguar-paper-v1", "jaguar-paper-v1:abc"])).toBe(true);
    expect(apply).toHaveBeenCalledWith(["jaguar-paper-v1", "jaguar-paper-v1:abc"]);
    stop();
  });

  it("applies nothing when any key has no taker (the page reloads instead)", () => {
    const apply = vi.fn();
    const stop = takeLive((k) => k.startsWith("jaguar-paper-v1"), apply);
    expect(applyLive(["jaguar-paper-v1", "jaguar-notes"])).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    stop();
  });

  it("has nothing to do for no keys, and forgets a removed taker", () => {
    expect(applyLive([])).toBe(true);
    const stop = takeLive(() => true, vi.fn());
    stop();
    expect(applyLive(["jaguar-paper-v1"])).toBe(false);
  });
});
