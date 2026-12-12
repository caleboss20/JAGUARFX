import { describe, expect, it } from "vitest";
import {
  cleanStepPictures,
  insertStep,
  removeStep,
  renameStep,
  setStepPicture,
} from "./plan-steps";

const PIC = "data:image/jpeg;base64,AAAA";
const base = {
  steps: ["Mark the range", "Wait for the break", "Enter on the retest"],
  stepPictures: ["", PIC, ""],
};

describe("plan step pictures", () => {
  it("keep each picture with its step when steps are added or removed", () => {
    const added = insertStep(base, 1);
    expect(added.steps[2]).toBe("Wait for the break");
    expect(added.stepPictures[2]).toBe(PIC);
    const removed = removeStep(base, 0);
    expect(removed.steps[0]).toBe("Wait for the break");
    expect(removed.stepPictures[0]).toBe(PIC);
    expect(renameStep(base, 1, "Wait for a clean break").stepPictures[1]).toBe(PIC);
  });

  it("accept only Jaguar's own small pictures", () => {
    expect(setStepPicture(base, 0, PIC).stepPictures[0]).toBe(PIC);
    expect(setStepPicture(base, 0, "https://evil.example/x.png").stepPictures[0]).toBe("");
    expect(setStepPicture(base, 0, "data:image/svg+xml;base64,PHN2Zz4=").stepPictures[0]).toBe("");
    expect(setStepPicture(base, 1, "").stepPictures[1]).toBe("");
  });

  it("clean damaged saved pictures to the steps' length", () => {
    expect(cleanStepPictures("junk", 2)).toEqual(["", ""]);
    expect(cleanStepPictures([PIC, 5, "javascript:x", PIC], 3)).toEqual([PIC, "", ""]);
  });
});
