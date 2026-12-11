import { expect, it } from "vitest";
import { sessionsAt } from "./session-bands";

it("knows which sessions are open (UTC), with London and New York overlapping", () => {
  const at = (h: number) => Date.UTC(2026, 11, 10, h, 30);
  expect(sessionsAt(at(3))).toEqual(["Asia"]);
  expect(sessionsAt(at(9))).toEqual(["London"]);
  expect(sessionsAt(at(13))).toEqual(["London", "New York"]);
  expect(sessionsAt(at(18))).toEqual(["New York"]);
  expect(sessionsAt(at(22))).toEqual([]);
});
