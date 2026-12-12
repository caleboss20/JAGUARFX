import { describe, expect, it } from "vitest";
import { shortcutLabel, toolForKey } from "./chart-shortcuts";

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
