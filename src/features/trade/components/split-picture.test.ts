import { describe, expect, it } from "vitest";
import { spreadLabels } from "./split-picture";

describe("spreadLabels", () => {
  it("leaves labels that are far apart where they are", () => {
    expect(spreadLabels([20, 60, 100], 9, 147)).toEqual([20, 60, 100]);
  });

  it("pushes close labels apart, keeping their order", () => {
    // Target at 20 and part 2 at 23: part 2 moves down to 30.
    expect(spreadLabels([20, 23, 100], 9, 147)).toEqual([20, 30, 100]);
  });

  it("works whatever order the labels come in", () => {
    expect(spreadLabels([23, 20], 9, 147)).toEqual([30, 20]);
  });

  it("moves the stack back up when it would run off the bottom", () => {
    const out = spreadLabels([140, 142, 145], 9, 147);
    expect(out).toEqual([127, 137, 147]);
  });

  it("never goes above the top", () => {
    expect(spreadLabels([2, 4], 9, 147)).toEqual([9, 19]);
  });
});
