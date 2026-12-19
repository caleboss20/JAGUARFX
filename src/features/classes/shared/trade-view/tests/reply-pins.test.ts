import { describe, expect, it } from "vitest";
import type { Reply } from "../../server/talk";
import { pinnedReplies, timeframeFor } from "../reply-pins";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const opened = Date.UTC(2026, 11, 16, 11);
const trade = { openedAt: opened, closedAt: opened + HOUR };
const reply = (id: string, spot: Reply["spot"]): Reply => ({
  id,
  trade: "t",
  words: id,
  madeAt: 1,
  seenAt: null,
  answer: null,
  spot,
});

describe("replies pinned to the chart", () => {
  it("numbers only the ones with a spot, in the order they were written", () => {
    const spot = { at: 1, price: 2 };
    const list = pinnedReplies([reply("a", spot), reply("b", null), reply("c", spot)]);
    expect(list.map((r) => [r.id, r.number])).toEqual([
      ["a", 1],
      ["c", 2],
    ]);
  });
  it("stays on the open timeframe when it shows the spot", () => {
    expect(timeframeFor({ at: opened, price: 1 }, trade, "5m")).toBe("5m");
    expect(timeframeFor({ at: opened, price: 1 }, trade, "7m")).toBe("7m");
  });
  it("goes up to the first timeframe that reaches it, before or after the trade", () => {
    expect(timeframeFor({ at: opened - 10 * DAY, price: 1 }, trade, "5m")).toBe("1h");
    expect(timeframeFor({ at: opened + 3 * DAY, price: 1 }, trade, "5m")).toBe("4h");
    expect(timeframeFor({ at: 0, price: 1 }, trade, "5m")).toBe("1w");
  });
  it("needs no room after a trade that is still running", () => {
    const running = { openedAt: opened, closedAt: null };
    expect(timeframeFor({ at: opened + 9 * DAY, price: 1 }, running, "1m")).toBe("1m");
  });
});
