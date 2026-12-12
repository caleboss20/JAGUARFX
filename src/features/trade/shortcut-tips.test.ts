import { describe, expect, it } from "vitest";
import { noteClick, readTips, TIP_AFTER_CLICKS, tipFor } from "./shortcut-tips";

const fresh = readTips("");
const clicks = (action: string, n: number, start = fresh) => {
  let state = start;
  let tip = null;
  for (let i = 0; i < n; i++) ({ state, tip } = noteClick(state, action));
  return { state, tip };
};

describe("shortcut tips", () => {
  it("shows a tip on the third click, once", () => {
    expect(clicks("reset", TIP_AFTER_CLICKS - 1).tip).toBeNull();
    const third = clicks("reset", TIP_AFTER_CLICKS);
    expect(third.tip?.keys).toBe("Alt+R");
    expect(clicks("reset", 5, third.state).tip).toBeNull(); // never again
  });
  it("tools take their key from the shortcut table", () => {
    expect(tipFor("tool:trend")?.keys).toBe("Alt+T");
    expect(tipFor("tool:rect")?.keys).toBe("Alt+Shift+R");
    expect(tipFor("tool:cursor")).toBeNull();
    expect(tipFor("nothing")).toBeNull();
  });
  it("shows nothing when turned off", () => {
    expect(clicks("reset", 3, { ...fresh, off: true }).tip).toBeNull();
  });
  it("reads damaged saved values safely", () => {
    expect(readTips("junk")).toEqual({ counts: {}, shown: [], off: false });
    expect(readTips('{"counts":{"reset":"x","zoom":2},"shown":[1,"fit"],"off":"yes"}')).toEqual({
      counts: { zoom: 2 },
      shown: ["fit"],
      off: false,
    });
  });
});
