import { expect, it } from "vitest";
import { drewSomething, mappedToday, markMapped, readMapped } from "./structure-map";

const today = new Date(2026, 11, 12, 9).getTime();
const tomorrow = new Date(2026, 11, 13, 9).getTime();

it("a market is mapped for the day you draw on it", () => {
  const m = markMapped({}, "BTCUSDT", today);
  expect(mappedToday(m, "BTCUSDT", today)).toBe(true);
  expect(mappedToday(m, "ETHUSDT", today)).toBe(false);
  expect(mappedToday(m, "BTCUSDT", tomorrow)).toBe(false);
});

it("only a new drawing counts, and damaged saves read as nothing", () => {
  expect(drewSomething(new Set(["a"]), [{ id: "a" }])).toBe(false);
  expect(drewSomething(new Set(["a"]), [{ id: "a" }, { id: "b" }])).toBe(true);
  expect(readMapped("{oops")).toEqual({});
  expect(readMapped('{"BTCUSDT":"2026-12-12","X":5}')).toEqual({ BTCUSDT: "2026-12-12" });
});
