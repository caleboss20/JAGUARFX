import { expect, it } from "vitest";
import { asList, asRecord, parseStored } from "./stored";

it("turns damaged saves into empty, valid values", () => {
  for (const raw of ['{"cut off', "null", "5", '"text"', '{"a":1}'])
    expect(parseStored(raw, [] as number[])).toEqual([]);
  for (const raw of ['{"cut off', "null", "5", "[1]"]) expect(parseStored(raw, {})).toEqual({});
  expect(parseStored("[1,null,2]", [] as number[])).toEqual([1, 2]);
  expect(parseStored('{"a":1}', {})).toEqual({ a: 1 });
  expect(parseStored("true", false)).toBe(true);
  expect(parseStored("3", false)).toBe(false);
});

it("keeps only records in a list", () => {
  expect(asList([{ a: 1 }, null, 3, [1], "x"])).toEqual([{ a: 1 }]);
  expect(asList({ a: 1 })).toEqual([]);
  expect(asRecord([])).toBeNull();
});
