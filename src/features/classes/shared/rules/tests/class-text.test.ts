import { expect, it } from "vitest";
import { cleanText, hasLink, typedNumber } from "../class-text";

it("removes hidden characters and keeps every language", () => {
  expect(cleanText("  London\u202E \u200B Class\n\u0000 ")).toBe("London Class");
  for (const name of [
    "Édition Zürich",
    "تداول الذهب",
    "می\u200Cخواهم",
    "外汇课堂",
    "👩\u200D🏫 Gold",
  ])
    expect(cleanText(name)).toBe(name.normalize("NFC"));
});

it("spots web addresses, not ordinary sentences", () => {
  for (const t of ["https://x.y", "www.gold", "join t.me/abc", "pay at my-site.com now"])
    expect(hasLink(t)).toBe(true);
  for (const t of ["Risk 0.5 a trade. Come early.", "EUR/USD and gold", "Mr.Mensah teaches"])
    expect(hasLink(t)).toBe(false);
});

it("reads numbers the way different countries write them", () => {
  expect(["2500", "2,500", "2 500", "1,000,000", "2,500.50"].map(typedNumber)).toEqual([
    2500, 2500, 2500, 1_000_000, 2500.5,
  ]);
  expect(["0.5", "0,5"].map(typedNumber)).toEqual([0.5, 0.5]);
  for (const t of ["", " ", "abc", "1e9", "-5", "0x10", "1,2,3", "Infinity"])
    expect(typedNumber(t)).toBeNaN();
});
