/**
 * On a class account the mentor's rules count. A student who never chose guardrails
 * must not be locked by Jaguar's starting numbers (3 trades a day), and one who did
 * choose keeps their own.
 */
import { beforeEach, expect, it, vi } from "vitest";
import { chooseGuardrails, getPlanState } from "@/features/plan/plan-store";
import {
  getPaperState,
  lockReason,
  openClassAccount,
  placeOrder,
  dailyLimits,
} from "./paper-engine";

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
});

it("never locks a student by limits they didn't choose, and keeps the ones they did", () => {
  openClassAccount({ id: "c1", name: "London", startingBalance: 10_000 });
  expect(getPlanState().riskSetAt).toBeUndefined();
  for (let i = 0; i < 5; i++)
    expect(
      placeOrder({
        symbol: "BTCUSDT",
        displayName: "BTC/USD",
        side: "buy",
        type: "market",
        price: 48_000,
        size: 0.001,
        stopLoss: 47_000,
        leverage: 10,
      }),
    ).toBeNull();
  expect(getPaperState().positions).toHaveLength(5);
  expect(lockReason(getPaperState())).toBeNull();

  chooseGuardrails({ riskPerTradePct: 1, maxTradesPerDay: 3, dailyLossPct: 3 });
  expect(dailyLimits(10_000).maxTrades).toBe(3);
});
