import { describe, expect, it } from "vitest";
import {
  habits,
  nthOfDay,
  orderNote,
  revengeTrades,
  strengths,
  traits,
  type MirrorTrade,
} from "./mirror";

const MIN = 60_000;
const day = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();

/** A buy at 100 with its stop at 95 (1R = $5 a unit, size 10 = $50). */
function t(
  id: string,
  pnl: number,
  open: number,
  minutes: number,
  extra: Partial<MirrorTrade> = {},
): MirrorTrade {
  return {
    id,
    symbol: "EUR_USD",
    side: "buy",
    entry: 100,
    exit: 100 + pnl / 10,
    stopLoss: 95,
    initialStopLoss: 95,
    size: 10,
    pnl,
    openedAt: open,
    closedAt: open + minutes * MIN,
    reason: "manual",
    ...extra,
  };
}

describe("revenge trades", () => {
  it("finds trades opened within 15 minutes of a loss", () => {
    const ts = [
      t("a", -50, day(2, 9), 30),
      t("b", -40, day(2, 9, 35), 20),
      t("c", 30, day(2, 12), 10),
    ];
    expect([...revengeTrades(ts)]).toEqual(["b"]);
    expect(nthOfDay(ts).get("c")).toBe(3);
  });
});

describe("habits", () => {
  it("names revenge trading with its numbers and cost", () => {
    const ts: MirrorTrade[] = [];
    // Normal trades win; each loss is followed 5 minutes later by a losing revenge trade.
    for (let d = 2; d <= 8; d++) {
      ts.push(t(`w${d}`, 100, day(d, 8), 30));
      ts.push(t(`l${d}`, -50, day(d, 10), 30));
      ts.push(t(`r${d}`, -50, day(d, 10, 35), 20));
    }
    const h = habits(ts);
    const revenge = h.find((x) => x.id === "revenge")!;
    expect(revenge.title).toBe("You trade again right after a loss.");
    expect(revenge.evidence).toContain("7 trades");
    expect(revenge.cost).toBe(350);
  });

  it("sees winners cut short and losses past the stop", () => {
    const ts: MirrorTrade[] = [];
    for (let i = 0; i < 6; i++) ts.push(t(`w${i}`, 20, day(2 + i, 9), 10)); // +0.4R wins
    for (let i = 0; i < 6; i++) ts.push(t(`l${i}`, -100, day(2 + i, 14), 90)); // -2R losses
    const ids = habits(ts).map((x) => x.id);
    expect(ids).toContain("cut-winners");
    expect(ids).toContain("big-losses");
    expect(ids).toContain("hold-losers");
  });

  it("says nothing with too few trades", () => {
    expect(habits([t("a", -50, day(2, 9), 10)])).toEqual([]);
    expect(traits([t("a", -50, day(2, 9), 10)])).toBeNull();
  });

  it("names a feeling that costs money", () => {
    const ts = Array.from({ length: 6 }, (_, i) => t(`f${i}`, -30, day(2 + i, 9), 10));
    const reviews = Object.fromEntries(ts.map((x) => [x.id, { feelingIn: "🥱 Bored" }]));
    const f = habits(ts, reviews).find((x) => x.id === "feeling")!;
    expect(f.title).toBe("You lose money when you trade bored.");
  });
});

describe("strengths and traits", () => {
  it("praises stops and calm", () => {
    const ts = Array.from({ length: 12 }, (_, i) =>
      t(`x${i}`, i % 2 ? 150 : -50, day(2 + (i % 20), 9 + Math.floor(i / 20)), 60),
    );
    const s = strengths(ts).map((x) => x.id);
    expect(s).toContain("stops");
    expect(s).toContain("calm");
    expect(s).toContain("let-run");
    const tr = traits(ts)!;
    expect(tr.calm).toBe(100);
    expect(tr.discipline).toBeGreaterThan(80);
  });
});

describe("a word before an order", () => {
  const history: MirrorTrade[] = [];
  for (let d = 2; d <= 8; d++) {
    history.push(t(`w${d}`, 100, day(d, 8), 30));
    history.push(t(`l${d}`, -50, day(d, 10), 30));
    history.push(t(`r${d}`, -50, day(d, 10, 35), 20));
  }
  it("speaks up right after a loss when your record says it loses", () => {
    const lastLoss = t("now", -50, day(9, 10), 30);
    const note = orderNote([...history, lastLoss], {
      now: lastLoss.closedAt + 5 * MIN,
      riskUsd: 50,
    });
    expect(note).toMatch(/closed a loss 5 min ago/);
  });
  it("stays quiet otherwise", () => {
    expect(orderNote(history, { now: day(12, 9), riskUsd: 50 })).toBeNull();
  });
});
