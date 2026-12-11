import { expect, it } from "vitest";
import { CHART_COUNTS, MAX_CHARTS, toChartCount } from "./chart-layout";

it("offers layouts from 1 up to 16 charts", () => {
  expect(CHART_COUNTS[0]).toBe(1);
  expect(Math.max(...CHART_COUNTS)).toBe(MAX_CHARTS);
  expect(MAX_CHARTS).toBe(16);
});

it("turns any saved number into a layout we offer", () => {
  expect(toChartCount(4)).toBe(4);
  expect(toChartCount(7)).toBe(6); // the biggest layout that isn't larger
  expect(toChartCount(16)).toBe(16);
  expect(toChartCount(40)).toBe(16);
  expect(toChartCount(0)).toBe(1);
  expect(toChartCount(Number.NaN)).toBe(1);
  expect(toChartCount(2.6)).toBe(3);
});
