import { describe, expect, it } from "vitest";
import { formatLocal, guessCurrency, pickRates } from "./currency";

describe("your own currency", () => {
  it("guesses it from the device's region", () => {
    expect(guessCurrency("en-GH")).toBe("GHS");
    expect(guessCurrency("en-NG")).toBe("NGN");
    expect(guessCurrency("fr-SN")).toBe("XOF");
    expect(guessCurrency("pt-BR")).toBe("BRL");
    expect(guessCurrency("de-DE")).toBe("EUR");
    expect(guessCurrency("en-US")).toBeUndefined();
    expect(guessCurrency("en")).toBeUndefined();
  });
  it("formats with no decimals once it's big", () => {
    expect(formatLocal(500, "GHS", 15, "en-GH")).toMatch(/7,500/);
    expect(formatLocal(0.5, "GHS", 15, "en-GH")).toMatch(/7\.50/);
  });
  it("keeps only the currencies we list, with sane rates", () => {
    expect(pickRates({ rates: { GHS: 15.2, XYZ: 3, NGN: "x", KES: 129 } })).toEqual({
      GHS: 15.2,
      KES: 129,
    });
  });
});
