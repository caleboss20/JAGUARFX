import { describe, expect, it } from "vitest";
import { periodOf, rhythmStatus } from "./review-rhythm";
import { fromTemplate } from "./note-templates";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

describe("review rhythm", () => {
  it("knows each period", () => {
    // Wed 9 Dec 2026: the week starts Mon 7 Dec.
    expect(periodOf("weekly", at(2026, 12, 9)).from).toBe(at(2026, 12, 7, 0));
    expect(periodOf("quarterly", at(2026, 11, 20)).from).toBe(at(2026, 10, 1, 0));
    expect(periodOf("yearly", at(2026, 6, 1)).to).toBe(at(2027, 1, 1, 0));
  });

  it("is due near the end of a period, done once started", () => {
    expect(rhythmStatus("weekly", [], [], at(2026, 12, 8))).toBe("later"); // Tuesday
    expect(rhythmStatus("weekly", [], [], at(2026, 12, 11))).toBe("due"); // Friday
    expect(
      rhythmStatus(
        "weekly",
        [{ kind: "weekly", createdAt: at(2026, 12, 11) }],
        [],
        at(2026, 12, 12),
      ),
    ).toBe("done");
    // Last week's note doesn't count for this week.
    expect(
      rhythmStatus(
        "weekly",
        [{ kind: "weekly", createdAt: at(2026, 12, 4) }],
        [],
        at(2026, 12, 11),
      ),
    ).toBe("due");
    expect(rhythmStatus("yearly", [], [], at(2026, 12, 20))).toBe("due");
  });

  it("asks for a daily record only on days you traded", () => {
    expect(rhythmStatus("daily", [], [], at(2026, 12, 12))).toBe("later");
    expect(rhythmStatus("daily", [], [at(2026, 12, 12, 9)], at(2026, 12, 12))).toBe("due");
  });

  it("fills each new template with that period's numbers", () => {
    const trade = {
      id: "a",
      symbol: "BTCUSDT",
      side: "buy" as const,
      entry: 100,
      exit: 110,
      stopLoss: 95,
      size: 1,
      pnl: 10,
      closedAt: at(2026, 11, 3),
      openedAt: at(2026, 11, 3) - 600_000,
      reason: "manual" as const,
    };
    for (const kind of ["daily", "quarterly", "yearly"]) {
      const n = fromTemplate(kind, at(2026, 11, 3, 18), [trade], {});
      expect(n.kind).toBe(kind);
      expect(n.body).toContain("Trades: 1");
    }
  });
});
