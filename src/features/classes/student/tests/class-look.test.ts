import { expect, it } from "vitest";
import {
  classColour,
  COLOURS,
  contrast,
  inColour,
  NO_PICTURE,
  readPicked,
  readPicture,
} from "../class-look";

it("gives neighbours different colours, however many classes there are", () => {
  const at = (i: number) => classColour({}, String(i), i);
  for (let i = 0; i < 50; i++) expect(at(i)).not.toBe(at(i + 1));
});

it("uses the colour the student picked, and ignores a damaged save", () => {
  const picked = readPicked('{"a":"#123abc","b":"red; x","c":7,"d":"#12"}');
  expect(picked).toEqual({ a: "#123abc" });
  expect(classColour(picked, "a", 0)).toBe("#123abc");
  expect(classColour(picked, "b", 1)).toBe("#7a5af0");
  expect(classColour({}, "constructor", 0)).toBe("#ffa31a");
  for (const odd of ["", "{", "[1]", "null", '"#123abc"']) expect(readPicked(odd)).toEqual({});
});

it("keeps text readable on and in any colour at all", () => {
  // Every mix of five strengths of red, green and blue, with black and white among them.
  const steps = ["00", "40", "80", "c0", "ff"];
  const any = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
  for (const colour of [...any, ...Object.keys(COLOURS)]) {
    const style = inColour(colour).style as Record<string, string>;
    expect(style["--color-brand"]).toBe(colour);
    expect(contrast(style["--class-ink"], "#ffffff"), colour).toBeGreaterThanOrEqual(4.5);
    expect(contrast(style["--class-ink-dark"], "#1c1d20"), colour).toBeGreaterThanOrEqual(4.5);
    if (colour !== "#ffa31a")
      expect(contrast(colour, style["--color-brand-foreground"]), colour).toBeGreaterThan(4);
  }
});

it("shows only a photo our own button saved, never an address or a script", () => {
  expect(readPicture("")).toEqual({ kind: "jaguar" });
  expect(readPicture(NO_PICTURE)).toEqual({ kind: "none" });
  const photo = "data:image/jpeg;base64,/9j/4AAQ==";
  expect(readPicture(photo)).toEqual({ kind: "own", src: photo });
  for (const odd of [
    "https://example.com/a.jpg",
    "javascript:alert(1)",
    "data:image/svg+xml;base64,AAAA",
    `${photo}" onerror="x`,
    `data:image/jpeg;base64,${"A".repeat(1_000_001)}`,
  ])
    expect(readPicture(odd)).toEqual({ kind: "jaguar" });
});
