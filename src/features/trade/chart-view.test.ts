import { describe, expect, it } from "vitest";
import {
  GO_TO_DATE_CANDLES,
  MIN_VISIBLE_CANDLES,
  panFarRange,
  panRange,
  rangeForDate,
  zoomRange,
} from "./chart-view";

describe("moving the chart from the keyboard", () => {
  it("pans by candles and by a quarter screen", () => {
    expect(panRange({ from: 10, to: 110 }, -1)).toEqual({ from: 9, to: 109 });
    expect(panFarRange({ from: 0, to: 100 }, 1)).toEqual({ from: 25, to: 125 });
  });
  it("zooms keeping the right edge, never past the limits", () => {
    expect(zoomRange({ from: 0, to: 100 }, 1)).toEqual({ from: 20, to: 100 });
    expect(zoomRange({ from: 0, to: 100 }, -1)).toEqual({ from: -25, to: 100 });
    expect(zoomRange({ from: 95, to: 100 }, 1)).toEqual({
      from: 100 - MIN_VISIBLE_CANDLES,
      to: 100,
    });
  });
});

describe("go to a date", () => {
  const times = [1000, 1060, 1120, 1180, 1240];
  it("puts the candle at that time in the middle", () => {
    const j = rangeForDate(times, 1130);
    expect(j).toEqual({
      ok: true,
      range: { from: 2 - GO_TO_DATE_CANDLES / 2, to: 2 + GO_TO_DATE_CANDLES / 2 },
    });
  });
  it("says when the date is before the loaded candles or in the future", () => {
    expect(rangeForDate(times, 500)).toEqual({ ok: false, reason: "before", firstTime: 1000 });
    expect(rangeForDate(times, 9999)).toEqual({ ok: false, reason: "after" });
    expect(rangeForDate([], 1000)).toEqual({ ok: false, reason: "empty" });
  });
});
