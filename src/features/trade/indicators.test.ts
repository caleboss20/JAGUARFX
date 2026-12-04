import { describe, expect, it } from "vitest";
import {
  adx,
  cci,
  donchian,
  ichimoku,
  obv,
  pivots,
  psar,
  roc,
  supertrend,
  vwap,
  williamsR,
  wma,
} from "./chart-studies";
import {
  INDICATORS,
  INDICATOR_TYPES,
  STARTER_TEMPLATES,
  clampParam,
  fromTemplate,
  newIndicator,
  readIndicators,
  readTemplates,
} from "./indicators";

const bar = (time: number, o: number, h: number, l: number, c: number, volume?: number) => ({
  time,
  open: o,
  high: h,
  low: l,
  close: c,
  volume,
});
const rising = Array.from({ length: 60 }, (_, i) =>
  bar(i * 3600, 100 + i, 101 + i, 99 + i, 100.5 + i, 10),
);
const falling = Array.from({ length: 60 }, (_, i) =>
  bar(i * 3600, 200 - i, 201 - i, 199 - i, 199.5 - i, 10),
);

describe("new indicator maths", () => {
  it("WMA weights the newest close most", () => {
    expect(wma([1, 2, 3], 3)).toEqual([null, null, (1 + 4 + 9) / 6]);
  });
  it("VWAP is the volume-weighted typical price and restarts each day", () => {
    const v = vwap([
      bar(0, 0, 12, 6, 9, 1),
      bar(60, 0, 15, 9, 12, 3),
      bar(86400, 0, 30, 30, 30, 5),
    ]);
    expect(v[0]).toBe(9);
    expect(v[1]).toBeCloseTo((9 * 1 + 12 * 3) / 4);
    expect(v[2]).toBe(30);
  });
  it("Donchian is the highest high / lowest low", () => {
    const d = donchian([bar(0, 0, 5, 1, 3), bar(1, 0, 7, 2, 4), bar(2, 0, 6, 0, 4)], 2);
    expect(d.upper).toEqual([null, 7, 7]);
    expect(d.lower).toEqual([null, 1, 0]);
  });
  it("Supertrend sits under a rising market and over a falling one", () => {
    const up = supertrend(rising, 10, 3);
    expect(up.up.at(-1)).toBe(true);
    expect(up.line.at(-1)!).toBeLessThan(rising.at(-1)!.close);
    const down = supertrend(falling, 10, 3);
    expect(down.up.at(-1)).toBe(false);
    expect(down.line.at(-1)!).toBeGreaterThan(falling.at(-1)!.close);
  });
  it("Parabolic SAR trails under an uptrend", () => {
    const s = psar(rising, 0.02, 0.2);
    expect(s.at(-1)!).toBeLessThan(rising.at(-1)!.low);
  });
  it("Ichimoku's spans are shifted ahead and the lagging line behind", () => {
    const ich = ichimoku(rising, 9, 26, 52, 26);
    expect(ich.lagging[0]).toBe(rising[26].close);
    expect(ich.spanA.slice(0, 26).every((v) => v === null)).toBe(true);
  });
  it("CCI, Williams %R, ROC and ADX read a steady uptrend as strong", () => {
    expect(cci(rising, 20).at(-1)!).toBeGreaterThan(0);
    expect(williamsR(rising, 14).at(-1)!).toBeGreaterThan(-20);
    expect(
      roc(
        rising.map((b) => b.close),
        10,
      ).at(-1)!,
    ).toBeGreaterThan(0);
    const a = adx(rising, 14);
    expect(a.adx.at(-1)!).toBeGreaterThan(25);
    expect(a.plus.at(-1)!).toBeGreaterThan(a.minus.at(-1)!);
  });
  it("OBV adds volume on up closes and subtracts on down closes", () => {
    expect(obv([bar(0, 0, 0, 0, 10, 5), bar(1, 0, 0, 0, 11, 3), bar(2, 0, 0, 0, 9, 2)])).toEqual([
      0, 3, 1,
    ]);
  });
  it("pivot points come from the previous day", () => {
    const day = 86400;
    const p = pivots([bar(0, 0, 12, 6, 9), bar(3600, 0, 10, 8, 9), bar(day, 0, 11, 9, 10)], "day");
    expect(p.p[0]).toBeNull();
    expect(p.p[2]).toBe((12 + 6 + 9) / 3);
    expect(p.r1[2]).toBe(2 * 9 - 6);
  });
});

describe("indicator list", () => {
  it("every indicator has an explanation and sensible defaults", () => {
    for (const t of INDICATOR_TYPES) {
      const d = INDICATORS[t];
      expect(d.what.length).toBeGreaterThan(20);
      expect(d.how.length).toBeGreaterThan(20);
      for (const p of d.params) expect(p.def).toBeGreaterThanOrEqual(p.min);
    }
  });
  it("converts the old one-of-each settings", () => {
    const list = readIndicators(
      JSON.stringify({ rsi: { on: true, period: 9000 }, sma: { on: false }, ema: { on: true } }),
    );
    expect(list.map((i) => i.type)).toEqual(["rsi", "ema"]);
    expect(list[0].params.period).toBe(500);
    expect(list[1].params.period).toBe(50);
  });
  it("reads the new list and drops broken entries", () => {
    expect(readIndicators("{bad json")).toEqual([]);
    const list = readIndicators(
      JSON.stringify([
        { id: "a", type: "ema", params: { period: 9 }, color: "#123456" },
        { type: "nope" },
      ]),
    );
    expect(list).toEqual([{ id: "a", type: "ema", params: { period: 9 }, color: "#123456" }]);
  });
  it("a second copy of the same indicator gets its own colour", () => {
    const first = newIndicator("ema", []);
    const second = newIndicator("ema", [first]);
    expect(second.color).not.toBe(first.color);
  });
  it("keeps settings in range and on their step", () => {
    expect(clampParam("ema", "period", 0)).toBe(1);
    expect(clampParam("ema", "period", 20.6)).toBe(21);
    expect(clampParam("bb", "mult", 2.25)).toBe(2.3);
    expect(clampParam("psar", "step", 0.0234)).toBe(0.02);
  });
  it("templates round-trip and get fresh ids", () => {
    const tpl = readTemplates(JSON.stringify([STARTER_TEMPLATES[0]]))[0];
    expect(tpl.indicators.length).toBe(STARTER_TEMPLATES[0].indicators.length);
    const a = fromTemplate(tpl);
    const b = fromTemplate(tpl);
    expect(a[0].id).not.toBe(b[0].id);
  });
});
