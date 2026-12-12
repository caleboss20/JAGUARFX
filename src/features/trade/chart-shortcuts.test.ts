import { describe, expect, it } from "vitest";
import { isBoardKey, shortcutLabel, toolForKey } from "./chart-shortcuts";

const key = (
  code: string,
  mods: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>> = {},
) => ({
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  code,
  ...mods,
});

describe("chart shortcuts", () => {
  it("picks TradingView's tools with Alt + a letter", () => {
    expect(toolForKey(key("KeyH"))).toBe("hline");
    expect(toolForKey(key("KeyT"))).toBe("trend");
    expect(toolForKey(key("KeyF"))).toBe("fib");
  });
  it("ignores other keys and other modifiers", () => {
    expect(toolForKey(key("KeyH", { altKey: false }))).toBeUndefined();
    expect(toolForKey(key("KeyH", { ctrlKey: true }))).toBeUndefined();
    expect(toolForKey(key("KeyQ"))).toBeUndefined();
    expect(toolForKey(key("Digit1"))).toBeUndefined();
  });
  it("labels tools for tooltips", () => {
    expect(shortcutLabel("hline")).toBe("Alt+H");
    expect(shortcutLabel("gannfan")).toBe("");
  });
});

describe("board shortcut", () => {
  it("is Alt+B only", () => {
    expect(isBoardKey(key("KeyB"))).toBe(true);
    expect(isBoardKey(key("KeyB", { shiftKey: true }))).toBe(false);
    expect(isBoardKey(key("KeyB", { altKey: false }))).toBe(false);
    expect(toolForKey(key("KeyB"))).toBeUndefined(); // no drawing tool takes it
  });
});
