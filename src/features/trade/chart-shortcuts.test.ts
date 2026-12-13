import { describe, expect, it } from "vitest";
import {
  chartCommandForKey,
  intervalProblem,
  isBoardKey,
  layoutCommandForKey,
  shortcutLabel,
  SHORTCUT_GROUPS,
  toolForKey,
  typedInterval,
  watchlistStep,
  workspaceCommandForKey,
  type KeyPress,
} from "./chart-shortcuts";

type Mods = Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>>;
/** An Alt + key press by default. */
const key = (code: string, mods: Mods = {}, k = ""): KeyPress => ({
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  code,
  key: k,
  ...mods,
});
/** A plain key press: no modifiers. */
const plain = (k: string, mods: Mods = {}): KeyPress => key("", { altKey: false, ...mods }, k);

describe("drawing tool keys (TradingView's)", () => {
  it("picks the tools with Alt + a letter", () => {
    expect(toolForKey(key("KeyH"))).toBe("hline");
    expect(toolForKey(key("KeyT"))).toBe("trend");
    expect(toolForKey(key("KeyV"))).toBe("vline");
    expect(toolForKey(key("KeyC"))).toBe("cross");
    expect(toolForKey(key("KeyF"))).toBe("fib");
  });
  it("rectangle is Alt+Shift+R, as on TradingView; Alt+R is reset", () => {
    expect(toolForKey(key("KeyR", { shiftKey: true }))).toBe("rect");
    expect(toolForKey(key("KeyR"))).toBeUndefined();
    expect(chartCommandForKey(key("KeyR"))).toEqual({ type: "reset" });
  });
  it("ignores other keys and other modifiers", () => {
    expect(toolForKey(key("KeyH", { altKey: false }))).toBeUndefined();
    expect(toolForKey(key("KeyH", { ctrlKey: true }))).toBeUndefined();
    expect(toolForKey(key("KeyQ"))).toBeUndefined();
  });
  it("labels tools for tooltips", () => {
    expect(shortcutLabel("hline")).toBe("Alt+H");
    expect(shortcutLabel("rect")).toBe("Alt+Shift+R");
    expect(shortcutLabel("gannfan")).toBe("");
  });
  it("Alt+B is the board", () => {
    expect(isBoardKey(key("KeyB"))).toBe(true);
    expect(isBoardKey(key("KeyB", { shiftKey: true }))).toBe(false);
    expect(chartCommandForKey(key("KeyB"))).toEqual({ type: "board" });
  });
  it("Alt+K keeps the drawing tool on (not Ctrl+K, which searches markets)", () => {
    expect(chartCommandForKey(key("KeyK"))).toEqual({ type: "keepDrawing" });
    expect(chartCommandForKey(key("KeyK", { altKey: false, ctrlKey: true }))).toBeNull();
  });
});

describe("chart keys", () => {
  it("scale, picture, date and reset with Alt", () => {
    expect(chartCommandForKey(key("KeyL"))).toEqual({ type: "log" });
    expect(chartCommandForKey(key("KeyP"))).toEqual({ type: "percent" });
    expect(chartCommandForKey(key("KeyI"))).toEqual({ type: "invert" });
    expect(chartCommandForKey(key("KeyS"))).toEqual({ type: "snapshot" });
    expect(chartCommandForKey(key("KeyG"))).toEqual({ type: "goToDate" });
    expect(chartCommandForKey(key("", {}, "Enter"))).toEqual({ type: "fullscreen" });
  });
  it("Ctrl+Alt+H hides all drawings; Ctrl+/ opens the list", () => {
    expect(chartCommandForKey(key("KeyH", { ctrlKey: true }))).toEqual({ type: "hideDrawings" });
    expect(chartCommandForKey(plain("/", { ctrlKey: true }))).toEqual({ type: "help" });
    expect(chartCommandForKey(plain("/", { metaKey: true }))).toEqual({ type: "help" }); // Mac
  });
  it("arrows move the chart, unless a drawing is selected", () => {
    expect(chartCommandForKey(plain("ArrowLeft"))).toEqual({ type: "pan", bars: -1 });
    expect(chartCommandForKey(plain("ArrowRight"))).toEqual({ type: "pan", bars: 1 });
    expect(chartCommandForKey(plain("ArrowLeft"), { drawingSelected: true })).toBeNull();
    expect(chartCommandForKey(plain("ArrowLeft", { ctrlKey: true }))).toEqual({
      type: "panFar",
      direction: -1,
    });
    expect(chartCommandForKey(plain("ArrowUp", { ctrlKey: true }))).toEqual({
      type: "zoom",
      direction: 1,
    });
  });
  it("a number or a comma starts typing a timeframe; / opens indicators", () => {
    expect(chartCommandForKey(plain("1"))).toEqual({ type: "interval", text: "1" });
    expect(chartCommandForKey(plain(","))).toEqual({ type: "interval", text: "" });
    expect(chartCommandForKey(plain("/"))).toEqual({ type: "indicators" });
    expect(chartCommandForKey(plain("a"))).toBeNull(); // letters search for a market
  });
});

describe("keys around the chart", () => {
  it("Shift+B / Shift+S get a market order ready, with Alt a limit", () => {
    expect(workspaceCommandForKey(key("KeyB", { altKey: false, shiftKey: true }))).toEqual({
      type: "order",
      side: "buy",
      kind: "market",
    });
    expect(workspaceCommandForKey(key("KeyS", { shiftKey: true }))).toEqual({
      type: "order",
      side: "sell",
      kind: "limit",
    });
    expect(workspaceCommandForKey(key("KeyB", { altKey: false }))).toBeNull(); // plain b types
  });
  it("Alt+W pins the market", () => {
    expect(workspaceCommandForKey(key("KeyW"))).toEqual({ type: "watchlistAdd" });
  });
  it("layouts: . opens, Ctrl+S saves", () => {
    expect(layoutCommandForKey(plain("."))).toBe("open");
    expect(layoutCommandForKey(key("KeyS", { altKey: false, ctrlKey: true }))).toBe("save");
    expect(layoutCommandForKey(key("KeyS"))).toBeNull(); // Alt+S is the picture
  });
  it("watchlist: down or Space next, up or Shift+Space previous", () => {
    expect(watchlistStep(plain("ArrowDown"))).toBe(1);
    expect(watchlistStep(plain(" "))).toBe(1);
    expect(watchlistStep(plain(" ", { shiftKey: true }))).toBe(-1);
    expect(watchlistStep(plain("ArrowUp"))).toBe(-1);
    expect(watchlistStep(plain("x"))).toBe(0);
  });
});

describe("typing a timeframe", () => {
  it("reads numbers as minutes, like TradingView", () => {
    expect(typedInterval("15")).toBe("15m");
    expect(typedInterval("60")).toBe("1h");
    expect(typedInterval("240")).toBe("4h");
    expect(typedInterval("1440")).toBe("1d");
    expect(typedInterval("7")).toBe("7m");
  });
  it("reads S, H, D, W and capital M (months)", () => {
    expect(typedInterval("4H")).toBe("4h");
    expect(typedInterval("D")).toBe("1d");
    expect(typedInterval("1W")).toBe("1w");
    expect(typedInterval("3M")).toBe("3M");
    expect(typedInterval("15m")).toBe("15m"); // small m is minutes
  });
  it("refuses what isn't a timeframe", () => {
    expect(typedInterval("")).toBeNull();
    expect(typedInterval("0")).toBeNull();
    expect(typedInterval("abc")).toBeNull();
    expect(intervalProblem("abc", { forex: false, allowCustom: true })).toMatch(
      /isn't a timeframe/,
    );
  });
  it("says why it can't be used here", () => {
    expect(intervalProblem("1S", { forex: true, allowCustom: true })).toMatch(/Forex/);
    expect(intervalProblem("7", { forex: false, allowCustom: false })).toMatch(/Backtests/);
    expect(intervalProblem("15", { forex: false, allowCustom: false })).toBeNull();
  });
});

describe("the Ctrl+/ list", () => {
  it("lists every drawing tool key and no key twice", () => {
    const all = SHORTCUT_GROUPS.flatMap((g) => g.rows.map((r) => r.keys));
    expect(all).toContain("Alt+Shift+R");
    expect(new Set(all).size).toBe(all.length);
  });
});
