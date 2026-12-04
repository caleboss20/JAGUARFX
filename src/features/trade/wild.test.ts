/**
 * Wild mode rules. In Node there is no localStorage, so the engine keeps
 * accounts in memory: enough to check the rules.
 */
import { describe, expect, it } from "vitest";
import {
  activeAccountInfo,
  createAccount,
  deleteAccount,
  getPaperState,
  resetAccount,
  switchAccount,
} from "./paper-engine";
import { recordLine, type WildRecordEntry } from "./wild";

describe("Wild mode", () => {
  it("is locked from the first second, like a real account", () => {
    createAccount("Wild", 250, true, { source: "Savings", saveMonths: 6 });
    const info = activeAccountInfo();
    expect(info.wild?.since).toBeGreaterThan(0);
    expect(info.wild?.lockedAt).toBe(info.wild?.since);
    expect(info.wild?.source).toBe("Savings");
  });

  it("can't be reset, topped up or deleted", () => {
    const id = activeAccountInfo().id;
    const before = getPaperState().balance;
    resetAccount(before + 1_000);
    expect(getPaperState().balance).toBe(before);
    switchAccount("main");
    deleteAccount(id);
    switchAccount(id);
    expect(activeAccountInfo().id).toBe(id);
  });

  it("allows only one Wild account in play at a time", () => {
    const wildId = activeAccountInfo().id; // the locked one from above, not blown
    switchAccount("main");
    createAccount("Second Wild", 1_000, true);
    expect(activeAccountInfo().id).toBe("main");
    switchAccount(wildId);
    expect(activeAccountInfo().id).toBe(wildId);
  });

  it("writes the record in plain words", () => {
    const e: WildRecordEntry = {
      id: "x",
      name: "Wild",
      startingBalance: 500,
      since: 0,
      endedAt: 9 * 86_400_000,
      how: "blown",
      finalBalance: 41,
      locked: true,
    };
    expect(recordLine(e)).toBe("Wild: blown in 9 days ($500 down to $41)");
  });
});
