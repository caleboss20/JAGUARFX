import { expect, it } from "vitest";
import { yesterdayToReview } from "./review-yesterday";

const at = (day: number, h = 10) => new Date(2026, 11, day, h).getTime();
// Friday 11 Dec two trades, Saturday 12 Dec today... and Monday 14 Dec.
const closed = [
  { id: "a", closedAt: at(11, 9) },
  { id: "b", closedAt: at(11, 15) },
  { id: "old", closedAt: at(9) },
];

it("finds the last trading day before today and what's not reviewed", () => {
  expect(yesterdayToReview(closed, () => false, at(14))).toEqual({
    day: "2026-12-11",
    ids: ["a", "b"],
  });
  expect(yesterdayToReview(closed, (id) => id === "a", at(14))?.ids).toEqual(["b"]);
});

it("nothing to ask when it's all reviewed, or the only trades are today's", () => {
  expect(yesterdayToReview(closed, () => true, at(14))).toBeNull();
  expect(yesterdayToReview([{ id: "t", closedAt: at(14, 8) }], () => false, at(14))).toBeNull();
  expect(yesterdayToReview([], () => false, at(14))).toBeNull();
});
