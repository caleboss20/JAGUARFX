import { describe, expect, it } from "vitest";
import { sideSplit } from "./dashboard-stats";
import type { ClosedTrade } from "@/features/trade/paper-engine";

const t = (side: "buy" | "sell", pnl: number) => ({ side, pnl }) as ClosedTrade;

describe("buys against sells", () => {
  it("adds up what each side made and lost", () => {
    const s = sideSplit([
      t("buy", 50),
      t("buy", -20),
      t("sell", -30),
      t("sell", -10),
      t("sell", 15),
    ]);
    expect(s.buy).toMatchObject({ trades: 2, wins: 1, losses: 1, won: 50, lost: 20, net: 30 });
    expect(s.sell).toMatchObject({ trades: 3, wins: 1, losses: 2, won: 15, lost: 40, net: -25 });
    expect(s.verdict).toMatch(/buys made money and your sells lost \$25.00/);
  });
  it("stays quiet with too few trades", () => {
    expect(sideSplit([t("buy", 5)]).verdict).toBeNull();
  });
});
