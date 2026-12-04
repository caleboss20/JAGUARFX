/**
 * The drawings store: saving per market, and undo / redo.
 *
 * In Node there is no localStorage, so the store falls back to its in-memory
 * copy, which is exactly what we want here. Each test uses its own market
 * symbol so history from one test can't leak into another.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getDrawings,
  redoDrawings,
  saveDrawings,
  undoDrawings,
  visibleOn,
  type Drawing,
} from "./drawings-store";

const line = (id: string): Drawing => ({
  id,
  type: "trend",
  a: { time: 1, price: 100 },
  b: { time: 2, price: 110 },
});

let n = 0;
const freshSymbol = () => `TEST${n++}USDT`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Save, then move the clock past the 600 ms "same step" window. */
function step(symbol: string, list: Drawing[]) {
  saveDrawings(symbol, list);
  vi.advanceTimersByTime(1_000);
}

describe("saveDrawings / getDrawings", () => {
  it("keeps each market's drawings separate", () => {
    const btc = freshSymbol();
    const eth = freshSymbol();
    step(btc, [line("a")]);
    expect(getDrawings(btc)).toHaveLength(1);
    expect(getDrawings(eth)).toHaveLength(0);
  });
});

describe("undo / redo", () => {
  it("steps back and forward through changes", () => {
    const s = freshSymbol();
    step(s, [line("a")]);
    step(s, [line("a"), line("b")]);

    expect(undoDrawings(s)).toBe(true);
    expect(getDrawings(s).map((d) => d.id)).toEqual(["a"]);
    expect(undoDrawings(s)).toBe(true);
    expect(getDrawings(s)).toEqual([]);

    expect(redoDrawings(s)).toBe(true);
    expect(redoDrawings(s)).toBe(true);
    expect(getDrawings(s).map((d) => d.id)).toEqual(["a", "b"]);
  });

  it("returns false when there is nothing to undo or redo", () => {
    const s = freshSymbol();
    expect(undoDrawings(s)).toBe(false);
    expect(redoDrawings(s)).toBe(false);
  });

  it("merges rapid saves (typing, ticking levels) into one undo step", () => {
    const s = freshSymbol();
    step(s, [line("a")]);
    saveDrawings(s, [{ ...line("a"), label: "S" }]);
    vi.advanceTimersByTime(100);
    saveDrawings(s, [{ ...line("a"), label: "Su" }]);
    vi.advanceTimersByTime(100);
    saveDrawings(s, [{ ...line("a"), label: "Sup" }]);

    // One undo removes the whole label, back to the plain line.
    undoDrawings(s);
    expect(getDrawings(s)).toEqual([line("a")]);
  });

  it("clears redo after a new change", () => {
    const s = freshSymbol();
    step(s, [line("a")]);
    undoDrawings(s);
    step(s, [line("b")]);
    expect(redoDrawings(s)).toBe(false);
  });

  it("ignores saves that change nothing", () => {
    const s = freshSymbol();
    step(s, [line("a")]);
    step(s, [line("a")]);
    undoDrawings(s);
    expect(getDrawings(s)).toEqual([]);
  });
});

describe("visibleOn (Settings > Visibility)", () => {
  it("shows on every timeframe unless limited", () => {
    expect(visibleOn({}, "5m")).toBe(true);
    expect(visibleOn({ intervals: ["4h", "1d"] }, "4h")).toBe(true);
    expect(visibleOn({ intervals: ["4h", "1d"] }, "5m")).toBe(false);
  });
  it("hidden always wins", () => {
    expect(visibleOn({ hidden: true }, "5m")).toBe(false);
  });
});
