import { describe, expect, it } from "vitest";
import {
  crossedOnLast,
  isSavedAlert,
  isWaiting,
  markRung,
  parseAlerts,
  ringsOn,
  ringWords,
  ruleProblem,
  ruleWords,
  type IndicatorAlert,
  type IndicatorRule,
} from "./indicator-alerts";

const H = 3_600_000;
const START = Date.UTC(2026, 11, 1);
const barsOf = (closes: number[]) => closes.map((c, i) => ({ t: START + i * H, c }));
/** Just after the last candle closed. */
const nowFor = (closes: number[]) => START + closes.length * H + 5_000;

const alert = (rule: IndicatorRule, over: Partial<IndicatorAlert> = {}): IndicatorAlert => ({
  id: "ia-1",
  symbol: "BTCUSDT",
  interval: "1h",
  rule,
  createdAt: START,
  ...over,
});
const rsi30: IndicatorRule = { kind: "rsi", length: 14, level: 30, cross: "below" };
/** Gentle ups and downs (RSI near 50), then a sharp fall. */
const calm = Array.from({ length: 40 }, (_, i) => 100 + (i % 2));
const fall = [...calm, 90];

describe("when a rule happens", () => {
  it("rings on the candle that crosses, not on the ones after it", () => {
    expect(crossedOnLast(rsi30, calm)).toBe(false);
    expect(crossedOnLast(rsi30, fall)).toBe(true);
    expect(crossedOnLast(rsi30, [...fall, 85])).toBe(false); // still below: no new cross
  });

  it("knows which way it crossed", () => {
    expect(crossedOnLast({ ...rsi30, cross: "above" }, fall)).toBe(false);
    expect(crossedOnLast({ ...rsi30, cross: "above" }, [...fall, 110])).toBe(true);
  });

  it("price against an EMA, two EMAs, and MACD", () => {
    const jump = [...Array.from({ length: 60 }, () => 100), 110];
    const rings = (rule: IndicatorRule) => crossedOnLast(rule, jump);
    expect(rings({ kind: "price-ema", length: 20, cross: "above" })).toBe(true);
    expect(rings({ kind: "price-ema", length: 20, cross: "below" })).toBe(false);
    expect(rings({ kind: "ema-cross", fast: 5, slow: 20, cross: "above" })).toBe(true);
    expect(rings({ kind: "macd", cross: "above" })).toBe(true);
    expect(rings({ kind: "macd", cross: "below" })).toBe(false);
  });

  it("says no when there are too few candles to know", () => {
    expect(crossedOnLast(rsi30, [1, 2, 3])).toBe(false);
    expect(crossedOnLast(rsi30, [])).toBe(false);
    expect(crossedOnLast({ kind: "price-ema", length: 200, cross: "above" }, fall)).toBe(false);
  });
});

describe("when an alert rings", () => {
  const bars = barsOf(fall);
  const now = nowFor(fall);
  const candle = bars.at(-1)!.t;

  it("rings once, or each time when asked", () => {
    expect(ringsOn(alert(rsi30), bars, now)).toBe(candle);
    expect(ringsOn(alert(rsi30, { rangAt: candle }), bars, now)).toBeNull();
    expect(ringsOn(alert(rsi30, { rangAt: candle - 5 * H }), bars, now)).toBeNull();
    expect(ringsOn(alert(rsi30, { rangAt: candle - 5 * H, repeat: true }), bars, now)).toBe(candle);
    expect(ringsOn(alert(rsi30, { rangAt: candle, repeat: true }), bars, now)).toBeNull();
  });

  it("still reaches the phone when the open tab rang first on this candle", () => {
    expect(ringsOn(alert(rsi30, { rangAt: candle }), bars, now, true)).toBe(candle);
    expect(ringsOn(alert(rsi30, { rangAt: candle - H }), bars, now, true)).toBeNull();
  });

  it("ignores a candle that closed before the alert was set", () => {
    expect(ringsOn(alert(rsi30, { createdAt: now }), bars, now)).toBeNull();
  });

  it("ignores old news: a closed market, or prices running behind", () => {
    expect(ringsOn(alert(rsi30), bars, now + H)).toBeNull();
    expect(ringsOn(alert(rsi30), [], now)).toBeNull();
  });

  it("marks only the ones that rang", () => {
    const list = markRung([alert(rsi30), alert(rsi30, { id: "ia-2" })], [{ id: "ia-2", candle }]);
    expect(list.map(isWaiting)).toEqual([true, false]);
  });
});

describe("saved alerts are read with suspicion", () => {
  it("keeps good ones and drops the rest", () => {
    const good = alert(rsi30);
    const bad = [
      null,
      7,
      { ...good, symbol: "http://evil.example" },
      { ...good, interval: "1s" },
      { ...good, createdAt: "now" },
      { ...good, rule: { kind: "shell", cross: "above" } },
      { ...good, rule: { ...rsi30, length: 1e9 } },
      { ...good, rule: { ...rsi30, cross: "sideways" } },
      { ...good, rule: null },
      { ...good, id: "x".repeat(500) },
    ];
    expect(parseAlerts(JSON.stringify([good, ...bad]))).toEqual([good]);
    expect(bad.some(isSavedAlert)).toBe(false);
    expect(parseAlerts("{oops")).toEqual([]);
    expect(parseAlerts('{"a":1}')).toEqual([]);
    expect(parseAlerts(null)).toEqual([]);
  });

  it("caps the list", () => {
    const many = Array.from({ length: 500 }, (_, i) => alert(rsi30, { id: `a${i}` }));
    expect(parseAlerts(JSON.stringify(many))).toHaveLength(30);
  });
});

describe("words", () => {
  it("says what happened and never what to do", () => {
    expect(ruleWords(rsi30)).toBe("RSI (14) falls below 30");
    const w = ringWords(alert(rsi30), 64250.5);
    expect(w.title).toContain("RSI (14) fell below 30");
    expect(w.body).toContain("64,250.5");
    expect(`${w.title} ${w.body}`).not.toMatch(/\b(buy|sell)\b/i);
  });

  it("explains a rule that can't work", () => {
    expect(ruleProblem({ kind: "ema-cross", fast: 50, slow: 20, cross: "above" })).toMatch(/fast/);
    expect(ruleProblem({ kind: "rsi", length: 14, level: 120, cross: "above" })).toMatch(
      /0 to 100/,
    );
    expect(ruleProblem(rsi30)).toBeNull();
  });
});
