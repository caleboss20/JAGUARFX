import { expect, it } from "vitest";
import { addressOf, placeOf, type Place } from "../class-places";

const read = (address: string) => placeOf(new URLSearchParams(address.split("?")[1]));

it("gives every place an address that leads back to it", () => {
  const places: Place[] = [
    { at: "dashboard", example: false },
    { at: "dashboard", example: true },
    { at: "new" },
    { at: "class", classId: "a b&c", student: "Ama Serwaa", example: true },
    { at: "class", classId: "x", student: undefined, example: false },
    {
      at: "class",
      classId: "x",
      student: undefined,
      task: "t",
      use: "u",
      adding: true,
      example: false,
    },
    { at: "class", classId: "x", tab: "assignments", example: false },
    { at: "class", classId: "x", tab: "assignments", adding: true, example: false },
    { at: "class", classId: "x", tab: "assignments", adding: true, draft: "d", example: false },
    { at: "class", classId: "x", tab: "posts", example: false },
    { at: "class", classId: "x", tab: "posts", adding: true, example: false },
    { at: "learning", classId: "x", tab: "posts", example: false },
    { at: "students", classId: "x", example: false },
    { at: "library" },
    { at: "trade", classId: "x", student: "y", trade: "t 1", example: false },
    { at: "teach" },
    { at: "students", classId: undefined, example: true },
    { at: "learning", classId: undefined, tab: "class", example: true },
    { at: "learning", classId: "x", tab: "messages", example: false },
    { at: "learning", classId: "x", tab: "class", trade: "t", example: false },
    { at: "settings", classId: "x" },
    { at: "progress", classId: undefined, student: undefined, example: true },
    { at: "progress", classId: "x", student: "y", example: false },
  ];
  for (const place of places) expect(read(addressOf(place))).toEqual(place);
});

it("sends an odd address to the dashboard, and never opens settings for an example", () => {
  expect(read("/class?view=nonsense")).toEqual({ at: "dashboard", example: false });
  expect(read("/class?view=trade&trade=t")).toEqual({ at: "dashboard", example: false });
  expect(read("/class?view=settings")).toEqual({ at: "dashboard", example: false });
  expect(read("/class?class=x&view=settings&example=1").at).toBe("class");
});
