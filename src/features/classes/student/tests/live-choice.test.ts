import { expect, it } from "vitest";
import { waitsForClose, withChoice } from "../live-choice";

it("lets the mentor watch until the student says no, class by class", () => {
  expect(waitsForClose("", "a")).toBe(false);
  const saved = withChoice("", "a", true);
  expect(waitsForClose(saved, "a")).toBe(true);
  expect(waitsForClose(saved, "b")).toBe(false);
  const both = withChoice(saved, "b", true);
  expect(waitsForClose(withChoice(both, "a", false), "a")).toBe(false);
  expect(waitsForClose(withChoice(both, "a", false), "b")).toBe(true);
  expect(waitsForClose("{}", "constructor")).toBe(false);
});

it("keeps trades back when the choice can't be read, and can be set again", () => {
  for (const damaged of ["{oops", "7", "null", "[1]"]) {
    expect(waitsForClose(damaged, "a"), damaged).toBe(true);
    expect(waitsForClose(withChoice(damaged, "a", false), "a"), damaged).toBe(false);
  }
});
