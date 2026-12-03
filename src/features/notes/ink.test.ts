import { describe, expect, it } from "vitest";
import {
  inkSvg,
  outlineToPath,
  parseStrokes,
  roundPoint,
  strokePath,
  touches,
  type InkStroke,
} from "./ink";

const line: InkStroke = {
  tool: "pen",
  color: "#111",
  size: 4,
  pressure: false,
  points: [
    [0, 0, 0.5],
    [50, 0, 0.5],
    [100, 0, 0.5],
  ],
};

describe("ink", () => {
  it("draws a closed, smooth outline", () => {
    const d = strokePath(line);
    expect(d.startsWith("M")).toBe(true);
    expect(d).toContain("Q");
    expect(d.endsWith("Z")).toBe(true);
    expect(outlineToPath([[1, 1]])).toBe("");
  });
  it("rounds points to keep notes small", () => {
    expect(roundPoint(1.234, 5.678, 0.4567)).toEqual([1.2, 5.7, 0.46]);
  });
  it("erases only strokes the eraser touches", () => {
    expect(touches(line, 50, 3, 2)).toBe(true);
    expect(touches(line, 50, 40, 5)).toBe(false);
  });
  it("exports an SVG and survives bad saved data", () => {
    expect(inkSvg([line], 300)).toContain('viewBox="0 0 1000 300"');
    expect(parseStrokes("not json")).toEqual([]);
  });
});
