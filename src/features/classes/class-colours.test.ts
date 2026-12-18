import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CLASS_COLOURS, classColour, readPicked } from "./class-colours";

const css = readFileSync("src/app/globals.css", "utf8");

it("gives neighbours different colours, however many classes there are", () => {
  const at = (i: number) => classColour({}, String(i), i);
  for (let i = 0; i < 50; i++) expect(at(i)).not.toBe(at(i + 1));
});

it("uses the colour the student picked, and ignores a damaged save", () => {
  const picked = readPicked('{"a":"class-teal","b":"red; x","c":7}');
  expect(picked).toEqual({ a: "class-teal" });
  expect(classColour(picked, "a", 0)).toBe("class-teal");
  expect(classColour(picked, "b", 1)).toBe("class-violet");
  expect(classColour({}, "constructor", 0)).toBe("class-amber");
  for (const odd of ["", "{", "[1]", "null", '"class-teal"']) expect(readPicked(odd)).toEqual({});
});

/** How far apart two colours are in brightness, as WCAG measures it. */
const contrast = (a: string, b: string) => {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

it("has a light and a dark theme for each colour, with text that can be read", () => {
  for (const name of CLASS_COLOURS) {
    const [light, dark] = [...css.matchAll(new RegExp(`\\.${name} \\{([^}]*)\\}`, "g"))].map(
      (m) => new Map([...m[1].matchAll(/(--[\w-]+): (#\w{6})/g)].map((x) => [x[1], x[2]])),
    );
    expect(contrast(light.get("--color-brand-ink")!, "#ffffff"), name).toBeGreaterThan(4.5);
    expect(contrast(dark.get("--color-brand-ink")!, "#17191d"), name).toBeGreaterThan(4.5);
    // White on amber is the founder's choice for the brand; the others have no such reason.
    if (name !== "class-amber")
      expect(contrast(light.get("--color-brand")!, "#ffffff"), name).toBeGreaterThan(4.5);
  }
});
