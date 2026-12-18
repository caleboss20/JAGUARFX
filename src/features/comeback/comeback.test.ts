/** The comeback plan after a blown account (comeback.ts). */
import { describe, expect, it } from "vitest";
import type { ClosedTrade, PaperAccountInfo } from "@/features/trade/paper-engine";
import {
  COMEBACK_RISK_DEFAULT,
  COMEBACK_RISK_MAX,
  COMEBACK_RISK_MIN,
  COMEBACK_TRADES,
  comebackProgress,
  comebackRisk,
  latestSetback,
  overComebackRisk,
  SETBACK_WINDOW_MS,
  setbackCauses,
} from "./comeback";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 18, 12);
let n = 0;

/** A BTC buy: `risk` dollars at risk ($100 stop distance per BTC), `pnl` result. */
function trade(p: { pnl: number; at: number; risk?: number; stop?: boolean }): ClosedTrade {
  const size = (p.risk ?? 100) / 100;
  return {
    id: `t${++n}`,
    symbol: "BTCUSDT",
    side: "buy",
    entry: 50_000,
    exit: 50_000 + p.pnl / size,
    stopLoss: p.stop === false ? 0 : 49_900,
    size,
    pnl: p.pnl,
    fees: 0,
    openedAt: p.at - HOUR / 2,
    closedAt: p.at,
    reason: p.pnl < 0 ? "stop-loss" : "take-profit",
  } as unknown as ClosedTrade;
}

const account = (p: Partial<PaperAccountInfo> & { id: string }) =>
  ({ name: p.id, startingBalance: 10_000, ...p }) as unknown as PaperAccountInfo;

describe("latestSetback", () => {
  it("finds the newest blown Wild account or failed challenge in the last 14 days", () => {
    const s = latestSetback(
      [
        account({ id: "old", wild: { blownAt: NOW - 20 * DAY } as never }),
        account({ id: "wild", wild: { blownAt: NOW - 3 * DAY } as never }),
        account({ id: "ftmo", challenge: { failedAt: NOW - 1 * DAY } as never }),
      ],
      NOW,
    );
    expect(s).toMatchObject({ accountId: "ftmo", kind: "challenge", at: NOW - DAY });
  });

  it("calls a blown Apex account apex, and ignores setbacks over the window", () => {
    expect(
      latestSetback([account({ id: "a", wild: { blownAt: NOW - DAY, apex: true } as never })], NOW)
        ?.kind,
    ).toBe("apex");
    expect(
      latestSetback(
        [account({ id: "w", wild: { blownAt: NOW - SETBACK_WINDOW_MS - 1 } as never })],
        NOW,
      ),
    ).toBeNull();
  });

  it("has nothing to say without a setback", () => {
    expect(latestSetback([account({ id: "cub" })], NOW)).toBeNull();
  });
});

describe("setbackCauses", () => {
  it("names trades without a stop", () => {
    const causes = setbackCauses(
      [trade({ pnl: -400, at: NOW - 5 * HOUR, stop: false }), trade({ pnl: -100, at: NOW - HOUR })],
      10_000,
    );
    expect(causes[0].id).toBe("no-stop");
    expect(causes[0].text).toContain("$400.00");
  });

  it("names one huge loss and sizing up after a loss, biggest first", () => {
    const causes = setbackCauses(
      [
        trade({ pnl: -100, at: NOW - 3 * HOUR, risk: 100 }),
        trade({ pnl: -600, at: NOW - 2 * HOUR, risk: 600 }), // 6x the loss before it
        trade({ pnl: -100, at: NOW - HOUR, risk: 100 }),
      ],
      10_000,
    );
    expect(causes.map((c) => c.id)).toEqual(["one-big-loss", "size-up", "high-risk"]);
    expect(causes[0].text).toContain("75%");
  });

  it("names a no-stop trade once, and never counts it as sizing up", () => {
    const causes = setbackCauses(
      [
        trade({ pnl: -100, at: NOW - 3 * HOUR }),
        trade({ pnl: -500, at: NOW - 2 * HOUR, stop: false }),
        trade({ pnl: -100, at: NOW - HOUR }),
      ],
      10_000,
    );
    expect(causes.map((c) => c.id)).toEqual(["no-stop"]);
  });

  it("names a busy losing day", () => {
    const day = Date.UTC(2026, 11, 15, 9);
    const busy = Array.from({ length: 8 }, (_, i) => trade({ pnl: -50, at: day + i * HOUR }));
    const quiet = [1, 2, 3].map((d) => trade({ pnl: -20, at: day - d * DAY }));
    const causes = setbackCauses([...quiet, ...busy], 10_000);
    expect(causes.some((c) => c.id === "busy-day" && c.text.includes("8 trades"))).toBe(true);
  });

  it("names risk per trade far above 1%, after the dollar causes", () => {
    const causes = setbackCauses(
      [1, 2, 3].map((h) => trade({ pnl: -500, at: NOW - h * HOUR, risk: 500 })),
      10_000,
    );
    expect(causes.at(-1)?.id).toBe("high-risk");
  });

  it("says nothing when nothing was lost, and never lists more than 3", () => {
    expect(setbackCauses([trade({ pnl: 50, at: NOW })], 10_000)).toEqual([]);
  });
});

describe("comebackRisk", () => {
  it("suggests half what you risked", () => {
    // $200 on $10,000 = 2% a trade, so 1%.
    const closed = [1, 2, 3].map((h) => trade({ pnl: 10, at: NOW - h * HOUR, risk: 200 }));
    expect(comebackRisk(closed, 10_000)).toBe(1);
  });

  it("keeps the suggestion between 0.25% and 1%", () => {
    const huge = [1, 2, 3].map((h) => trade({ pnl: 10, at: NOW - h * HOUR, risk: 1_000 }));
    const tiny = [1, 2, 3].map((h) => trade({ pnl: 10, at: NOW - h * HOUR, risk: 10 }));
    expect(comebackRisk(huge, 10_000)).toBe(COMEBACK_RISK_MAX);
    expect(comebackRisk(tiny, 10_000)).toBe(COMEBACK_RISK_MIN);
  });

  it("falls back to 0.5% with too few trades to measure", () => {
    expect(comebackRisk([], 10_000)).toBe(COMEBACK_RISK_DEFAULT);
  });
});

describe("comebackProgress", () => {
  const plan = { setbackAt: NOW - DAY, startedAt: NOW - 10 * HOUR, riskPct: 0.5 };

  it("counts the trades since the plan started, and the ones that kept to it", () => {
    const closed = [
      trade({ pnl: -50, at: NOW - 20 * HOUR, risk: 300 }), // before the plan
      trade({ pnl: 30, at: NOW - 5 * HOUR, risk: 50 }), // 0.5%: kept
      trade({ pnl: -100, at: NOW - 3 * HOUR, risk: 100 }), // about 1%: over
      trade({ pnl: -20, at: NOW - HOUR, stop: false }), // no stop
    ];
    expect(comebackProgress(plan, closed, 10_000)).toEqual({ done: 3, kept: 1, finished: false });
  });

  it("finishes after COMEBACK_TRADES trades", () => {
    const closed = Array.from({ length: COMEBACK_TRADES + 2 }, (_, i) =>
      trade({ pnl: 5, at: NOW - i * 10 * 60_000, risk: 50 }),
    );
    const p = comebackProgress(plan, closed, 10_000);
    expect(p.done).toBe(COMEBACK_TRADES);
    expect(p.finished).toBe(true);
  });

  it("allows lot rounding just over the plan's risk", () => {
    expect(overComebackRisk(plan, 0.52)).toBe(false);
    expect(overComebackRisk(plan, 0.6)).toBe(true);
    expect(overComebackRisk(plan, undefined)).toBe(false);
  });
});
