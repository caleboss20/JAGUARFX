import { describe, expect, it } from "vitest";
import {
  INK_WIDTH,
  GROW_EDGE,
  GROW_STEP,
  grownHeight,
  inkStep,
  MAX_INK_HEIGHT,
  JOIN_MS,
  shouldJoin,
  inkSvg,
  outlineToPath,
  parseStrokes,
  roundPoint,
  strokePath,
  toInkPoint,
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

describe("toInkPoint (no ceiling: the whole drawing is reachable)", () => {
  const box = { left: 100, top: 250, width: 800 };
  it("maps the top-left corner to 0,0", () => {
    expect(toInkPoint(100, 250, box)).toEqual([0, 0]);
  });
  it("maps the very top edge to y = 0 wherever you are across", () => {
    for (const x of [100, 300, 500, 900]) expect(toInkPoint(x, 250, box)[1]).toBe(0);
  });
  it("maps the right edge to the full width", () => {
    expect(toInkPoint(900, 250, box)[0]).toBe(INK_WIDTH);
  });
  it("scales up and down the same way as across", () => {
    // 400px down an 800px-wide box = half the drawing width
    expect(toInkPoint(100, 650, box)[1]).toBe(INK_WIDTH / 2);
  });
  it("a line from the bottom to the top reaches the top", () => {
    const ys = [1000, 800, 600, 400, 250].map((y) => toInkPoint(400, y, box)[1]);
    expect(Math.min(...ys)).toBe(0);
  });
});

describe("inkStep", () => {
  const base = { drawing: false, clickMode: false, pointerType: "mouse", buttons: 0 };

  describe("hold mode (press and drag)", () => {
    it("press starts, move while pressed draws, release finishes", () => {
      expect(inkStep({ ...base, type: "down", buttons: 1 })).toBe("begin");
      expect(inkStep({ ...base, type: "move", drawing: true, buttons: 1 })).toBe("add");
      expect(inkStep({ ...base, type: "up", drawing: true })).toBe("finish");
    });
    it("moving without pressing does nothing", () => {
      expect(inkStep({ ...base, type: "move" })).toBe("ignore");
    });
    it("finishes if the release was missed", () => {
      expect(inkStep({ ...base, type: "move", drawing: true, buttons: 0 })).toBe("finish");
    });
    it("carries on if the browser dropped the line mid-drag", () => {
      expect(inkStep({ ...base, type: "move", drawing: false, buttons: 1 })).toBe("begin");
    });
  });

  describe("touchpad mode (click to start, click to finish)", () => {
    const tp = { ...base, clickMode: true };
    it("a click starts a line", () => {
      expect(inkStep({ ...tp, type: "down", buttons: 1 })).toBe("begin");
    });
    it("moving draws without holding the button", () => {
      expect(inkStep({ ...tp, type: "move", drawing: true, buttons: 0 })).toBe("add");
    });
    it("lifting the finger does not end the line", () => {
      expect(inkStep({ ...tp, type: "up", drawing: true })).toBe("ignore");
    });
    it("a second click finishes it", () => {
      expect(inkStep({ ...tp, type: "down", drawing: true, buttons: 1 })).toBe("finish");
    });
    it("moving before the first click draws nothing", () => {
      expect(inkStep({ ...tp, type: "move" })).toBe("ignore");
    });
    it("a stylus or finger still draws only while touching", () => {
      for (const pointerType of ["pen", "touch"]) {
        expect(inkStep({ ...tp, pointerType, type: "down", buttons: 1 })).toBe("begin");
        expect(inkStep({ ...tp, pointerType, type: "move", drawing: true, buttons: 0 })).toBe(
          "finish",
        );
        expect(inkStep({ ...tp, pointerType, type: "up", drawing: true })).toBe("finish");
      }
    });
  });
});

describe("shouldJoin (lift your finger and carry on = one line)", () => {
  const end = { x: 300, y: 40, at: 1000, pointerType: "mouse" };
  it("joins when you carry on from the same spot quickly", () => {
    expect(shouldJoin(end, { x: 300, y: 40, at: 1600, pointerType: "mouse" })).toBe(true);
  });
  it("allows a little wobble", () => {
    expect(shouldJoin(end, { x: 310, y: 50, at: 1600, pointerType: "mouse" })).toBe(true);
  });
  it("a new line somewhere else stays a new line", () => {
    expect(shouldJoin(end, { x: 500, y: 300, at: 1100, pointerType: "mouse" })).toBe(false);
  });
  it("after a pause it's a new line", () => {
    expect(shouldJoin(end, { x: 300, y: 40, at: 1000 + JOIN_MS + 1, pointerType: "mouse" })).toBe(
      false,
    );
  });
  it("nothing to join on the very first line", () => {
    expect(shouldJoin(null, { x: 300, y: 40, at: 1100, pointerType: "mouse" })).toBe(false);
  });
  it("a stylus or touch screen never joins (it can reach anywhere)", () => {
    expect(shouldJoin(end, { x: 300, y: 40, at: 1100, pointerType: "pen" })).toBe(false);
    expect(shouldJoin({ ...end, pointerType: "touch" }, { ...end, at: 1100 })).toBe(false);
  });
  it("a long climb made of several lifts adds up to one line", () => {
    // Each lift ends higher up; each restart is from the same spot.
    let last: typeof end | null = null;
    let lines = 0;
    let t = 0;
    for (const y of [900, 700, 500, 300, 100]) {
      t += 400;
      if (!shouldJoin(last, { x: 200, y: y + 200, at: t, pointerType: "mouse" })) lines++;
      t += 300;
      last = { x: 200, y, at: t, pointerType: "mouse" };
    }
    expect(lines).toBe(1);
  });
});

describe("broken points are never drawn", () => {
  it("a drawing that is off screen gives no point", () => {
    const [x, y] = toInkPoint(10, 10, { left: 0, top: 0, width: 0 });
    expect(Number.isFinite(x) || Number.isFinite(y)).toBe(false);
  });
  it("parseStrokes drops broken points and empty lines", () => {
    const json = JSON.stringify([
      {
        ...line,
        points: [
          [1, 2, 0.5],
          [null, null, 0.5],
          [3, 4, 0.5],
        ],
      },
      { ...line, points: [[null, 5, 0.5]] },
    ]);
    const out = parseStrokes(json);
    expect(out).toHaveLength(1);
    expect(out[0].points).toEqual([
      [1, 2, 0.5],
      [3, 4, 0.5],
    ]);
  });
});

describe("grownHeight (the paper grows as you write near the bottom)", () => {
  it("stays the same while you write higher up", () => {
    expect(grownHeight(450, 100)).toBe(450);
    expect(grownHeight(450, 450 - GROW_EDGE - 1)).toBe(450);
  });
  it("adds paper when you get near the bottom", () => {
    expect(grownHeight(450, 450 - GROW_EDGE)).toBe(450 + GROW_STEP);
  });
  it("adds enough paper if you go past the bottom", () => {
    const h = grownHeight(450, 1200);
    expect(h - GROW_EDGE).toBeGreaterThan(1200);
  });
  it("keeps going page after page", () => {
    let h = 450;
    for (let y = 0; y < 3000; y += 50) h = grownHeight(h, y);
    expect(h).toBeGreaterThan(3000);
  });
  it("has a safe limit", () => {
    expect(grownHeight(MAX_INK_HEIGHT, MAX_INK_HEIGHT)).toBe(MAX_INK_HEIGHT);
  });
  it("ignores broken points", () => {
    expect(grownHeight(450, NaN)).toBe(450);
  });
});
