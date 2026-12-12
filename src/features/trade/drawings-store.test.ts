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
  placeCopy,
  redoDrawings,
  saveDrawings,
  undoDrawings,
  visibleOn,
  type Drawing,
  intervalsFor,
  choiceOf,
  timeframesLabel,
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

describe("placeCopy", () => {
  it("moves a drawing to a new point and keeps its shape in percent", () => {
    const d = {
      id: "x",
      type: "trend",
      a: { time: 100, price: 40000 },
      b: { time: 200, price: 44000 },
      locked: true,
    } as Drawing;
    const c = placeCopy(d, { time: 1000, price: 1.1 }) as Drawing & {
      b: { time: number; price: number };
    };
    expect(c.id).not.toBe("x");
    expect(c.locked).toBe(false);
    expect(c.a).toEqual({ time: 1000, price: 1.1 });
    expect(c.b.time).toBe(1100);
    expect(c.b.price).toBeCloseTo(1.21);
  });

  it("moves a position box's stop and target too", () => {
    const d = {
      id: "p",
      type: "long",
      a: { time: 0, price: 100 },
      b: { time: 10, price: 100 },
      sl: 90,
      tp: 120,
    } as Drawing;
    const c = placeCopy(d, { time: 5, price: 200 }) as Drawing & { sl: number; tp: number };
    expect(c.sl).toBe(180);
    expect(c.tp).toBe(240);
  });
});

describe("which timeframes a drawing shows on", () => {
  it("all, this one and higher, or only this one", () => {
    expect(intervalsFor("all", "4h")).toBeUndefined();
    expect(intervalsFor("only", "4h")).toEqual(["4h"]);
    const up = intervalsFor("higher", "4h")!;
    expect(up[0]).toBe("4h");
    expect(up).toContain("1d");
    expect(up).not.toContain("1h");
  });

  it("reads a drawing's list back as a choice", () => {
    expect(choiceOf(undefined, "4h")).toBe("all");
    expect(choiceOf(intervalsFor("higher", "4h"), "4h")).toBe("higher");
    expect(choiceOf(["4h"], "4h")).toBe("only");
    expect(choiceOf(["1m", "1d"], "4h")).toBeNull();
  });

  it("labels it shortly", () => {
    expect(timeframesLabel(undefined)).toBe("All");
    expect(timeframesLabel(["4h"])).toBe("4h only");
    expect(timeframesLabel(intervalsFor("higher", "4h"))).toBe("4h+");
    expect(timeframesLabel(["1m", "1d"])).toBe("Custom");
  });

  it("a 4h line set to 4h and higher stays off the 1m chart", () => {
    const line = { intervals: intervalsFor("higher", "4h") };
    expect(visibleOn(line, "1m")).toBe(false);
    expect(visibleOn(line, "1d")).toBe(true);
  });
});
