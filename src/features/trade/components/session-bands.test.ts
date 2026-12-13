import { expect, it } from "vitest";
import { sessionLabelX, sessionsAt } from "./session-bands";

it("knows which sessions are open (UTC), with London and New York overlapping", () => {
  const at = (h: number) => Date.UTC(2026, 11, 10, h, 30);
  expect(sessionsAt(at(3))).toEqual(["Asia"]);
  expect(sessionsAt(at(9))).toEqual(["London"]);
  expect(sessionsAt(at(13))).toEqual(["London", "New York"]);
  expect(sessionsAt(at(18))).toEqual(["New York"]);
  expect(sessionsAt(at(22))).toEqual([]);
});

it("keeps session names clear of the Vela logo and whole", () => {
  expect(sessionLabelX(300, 500)).toBe(302);
  expect(sessionLabelX(-200, 400)).toBe(50); // began off screen: starts after the logo
  expect(sessionLabelX(-200, 60)).toBeNull(); // too little of it left to name
});

it("moves a session name past one already written instead of overlapping it", () => {
  expect(sessionLabelX(-100, 600, 40, [[50, 90]])).toBe(98);
  expect(sessionLabelX(300, 600, 40, [[50, 90]])).toBe(302); // no clash: stays put
  expect(sessionLabelX(-100, 120, 40, [[50, 90]])).toBeNull(); // no room left beside it
});
