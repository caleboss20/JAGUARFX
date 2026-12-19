import { describe, expect, it } from "vitest";
import { FIRST_LOOK, lookName, PIN_COLOURS, PIN_SHAPES, readLook } from "./pin-look";

describe("how a pin looks", () => {
  it("reads every look back from its name", () => {
    for (const { id: shape } of PIN_SHAPES)
      for (const { id: colour } of PIN_COLOURS) {
        const name = lookName({ shape, colour });
        expect(name).toMatch(/^[a-z]{1,20}$/); // what the database takes
        expect(readLook(name)).toEqual({ shape, colour });
      }
  });
  it("gives the first look for anything it doesn't know", () => {
    for (const bad of ["", "rocketamber", "pushpin", null, 4, {}])
      expect(readLook(bad)).toEqual(FIRST_LOOK);
  });
});
