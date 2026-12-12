import { describe, expect, it } from "vitest";
import { createPriceGuard, isPossiblePrice, readMessage } from "./price-guard";

describe("isPossiblePrice", () => {
  it("only accepts finite numbers above zero", () => {
    expect(isPossiblePrice(65_000.5)).toBe(true);
    for (const bad of [0, -1, NaN, Infinity, "65000", null, undefined, {}])
      expect(isPossiblePrice(bad)).toBe(false);
  });
});

describe("price guard", () => {
  it("believes the first price once a second one agrees, then lets normal moves through", () => {
    const g = createPriceGuard("crypto");
    expect(g.accept(65_000)).toBe(false);
    expect(g.accept(65_020)).toBe(true);
    expect(g.accept(65_120)).toBe(true);
    expect(g.accept(64_900)).toBe(true);
    expect(g.dropped()).toBe(1);
  });

  it("never believes a lone wild first price", () => {
    const g = createPriceGuard("crypto");
    expect(g.accept(650_000)).toBe(false);
    expect(g.accept(0)).toBe(false);
    expect(g.accept(65_000)).toBe(false);
    expect(g.accept(65_010)).toBe(true);
  });

  it("starts from an anchor when it has one", () => {
    const g = createPriceGuard("crypto");
    g.anchor(65_000);
    expect(g.accept(65_050)).toBe(true);
    expect(g.accept(650_000)).toBe(false);
    g.anchor(1); // only used while there's no price yet
    expect(g.accept(65_060)).toBe(true);
  });

  it("drops zero, negative, broken and wildly jumping prices", () => {
    const g = createPriceGuard("crypto");
    g.anchor(65_000);
    expect(g.accept(0)).toBe(false);
    expect(g.accept(-5)).toBe(false);
    expect(g.accept(Number("65 000\u0000"))).toBe(false);
    expect(g.accept(650_000)).toBe(false);
    expect(g.accept(65_050)).toBe(true); // the market carries on from the last good price
    expect(g.dropped()).toBe(4);
  });

  it("is tighter for forex than crypto", () => {
    const fx = createPriceGuard("forex");
    fx.anchor(1.1);
    expect(fx.accept(1.2)).toBe(false); // +9% in one tick: impossible for EUR/USD
    const crypto = createPriceGuard("crypto");
    crypto.anchor(1.1);
    expect(crypto.accept(1.2)).toBe(true);
  });

  it("accepts a real gap once several prices agree on it", () => {
    const g = createPriceGuard("forex");
    g.anchor(150);
    expect(g.accept(140)).toBe(false);
    expect(g.accept(140.2)).toBe(false);
    expect(g.accept(140.1)).toBe(true); // three agreeing prices: the market really is there
    expect(g.accept(140.15)).toBe(true);
  });

  it("doesn't let scattered bad prices move the level", () => {
    const g = createPriceGuard("crypto");
    g.anchor(65_000);
    expect(g.accept(1)).toBe(false);
    expect(g.accept(500_000)).toBe(false);
    expect(g.accept(2)).toBe(false);
    expect(g.accept(65_010)).toBe(true);
  });
});

describe("readMessage", () => {
  it("reads JSON and returns null for broken or huge messages", () => {
    expect(readMessage('{"a":1}')).toEqual({ a: 1 });
    expect(readMessage("{broken")).toBeNull();
    expect(readMessage("x".repeat(70_000))).toBeNull();
    expect(readMessage(new ArrayBuffer(2))).toBeNull();
  });
});
