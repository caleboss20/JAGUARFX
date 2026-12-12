import { describe, expect, it } from "vitest";
import {
  changedInputs,
  hiddenStudies,
  keepSavedVisibility,
  MAX_VELA_INDICATORS,
  newVelaStudy,
  readVelaStudies,
  VELA_INDICATORS,
  velaStudyLabel,
  type VelaStudy,
} from "./vela-indicators";

describe("Vela's indicators", () => {
  it("lists each once, with a name and a line of explanation", () => {
    expect(VELA_INDICATORS.length).toBe(105);
    expect(new Set(VELA_INDICATORS.map((i) => i.type)).size).toBe(105);
    for (const i of VELA_INDICATORS) {
      expect(i.name, i.type).toBeTruthy();
      expect(i.short, i.type).toMatch(/\.$/);
    }
  });

  it("reads back a saved list", () => {
    const list = [newVelaStudy("rsi", { length: 21 }), { ...newVelaStudy("macd"), hidden: true }];
    expect(readVelaStudies(JSON.stringify(list))).toEqual(list);
  });

  it("leaves out anything broken or unknown", () => {
    expect(readVelaStudies("not json")).toEqual([]);
    expect(readVelaStudies('{"a":1}')).toEqual([]);
    const mixed = [null, { type: "nope" }, { id: "a", type: "rsi", inputs: { length: {}, x: 2 } }];
    expect(readVelaStudies(JSON.stringify(mixed))).toEqual([
      { id: "a", type: "rsi", inputs: { x: 2 } },
    ]);
  });

  it("gives a repeated id a new one and stops at the limit", () => {
    const many = Array.from({ length: 30 }, () => ({ id: "same", type: "ema" }));
    const list = readVelaStudies(JSON.stringify(many));
    expect(list.length).toBe(MAX_VELA_INDICATORS);
    expect(new Set(list.map((s) => s.id)).size).toBe(MAX_VELA_INDICATORS);
  });

  it("saves only the settings that were changed", () => {
    const schema = [
      { key: "length", defval: 14 },
      { key: "color", defval: "#fff" },
    ];
    expect(changedInputs(schema, { length: 21, color: "#fff", other: 1 })).toEqual({ length: 21 });
  });

  it("starts a comparison with another market", () => {
    expect(newVelaStudy("correlation-coefficient").inputs).toEqual({ symbol: "ETHUSDT" });
  });

  it("names a study by its length", () => {
    expect(velaStudyLabel(newVelaStudy("ema", { length: 50 }))).toBe(
      "Exponential Moving Average 50",
    );
  });
});

describe("indicators on the whiteboard", () => {
  const saved: VelaStudy[] = [
    { id: "a", type: "rsi", inputs: { length: 14 } },
    { id: "b", type: "ema", inputs: {}, hidden: true },
  ];
  it("hides every indicator on the chart only", () => {
    expect(hiddenStudies(saved).every((s) => s.hidden)).toBe(true);
    expect(saved[0]).not.toHaveProperty("hidden"); // the saved list isn't changed
  });
  it("saves a change made on the board with each indicator's own visibility", () => {
    const fromChart: VelaStudy[] = [
      { id: "a", type: "rsi", inputs: { length: 21 }, hidden: true },
      { id: "b", type: "ema", inputs: {}, hidden: true },
    ];
    expect(keepSavedVisibility(fromChart, saved)).toEqual([
      { id: "a", type: "rsi", inputs: { length: 21 } },
      { id: "b", type: "ema", inputs: {}, hidden: true },
    ]);
  });
});
