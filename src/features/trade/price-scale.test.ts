import { describe, expect, it } from "vitest";
import { NORMAL_SCALE, readPriceScale, toggleScale } from "./price-scale";

describe("price scale switches", () => {
  it("reads damaged values as the normal scale", () => {
    expect(readPriceScale("")).toEqual(NORMAL_SCALE);
    expect(readPriceScale("junk{")).toEqual(NORMAL_SCALE);
    expect(readPriceScale('{"log":"yes"}')).toEqual(NORMAL_SCALE);
  });
  it("log and percent turn each other off; invert is separate", () => {
    const log = toggleScale(NORMAL_SCALE, "log");
    expect(log).toEqual({ log: true, percent: false, invert: false });
    expect(toggleScale(log, "percent")).toEqual({ log: false, percent: true, invert: false });
    expect(toggleScale(log, "invert")).toEqual({ log: true, percent: false, invert: true });
    expect(readPriceScale('{"log":true,"percent":true}').percent).toBe(false);
  });
});
