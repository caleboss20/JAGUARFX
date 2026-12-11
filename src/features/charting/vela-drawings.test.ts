import { describe, expect, it } from "vitest";
import { placeCopy, type Drawing, type VelaDrawing } from "@/features/trade/drawings-store";
import { asOwn, mergeDocs, toDocs, toolOf, velaToolFor, type VelaDoc } from "./vela-drawings";

const doc = (id: string, type: string, n: number, more: Partial<VelaDoc> = {}): VelaDoc => ({
  id,
  type,
  paneId: "price",
  anchors: Array.from({ length: n }, (_, i) => ({ time: 1000 * (100 + i), price: 10 + i })),
  style: { lineColor: "#38c0fd26", lineWidth: 2, lineStyle: "dashed" },
  locked: false,
  visible: true,
  ...more,
});
const supply: Drawing = {
  id: "s",
  type: "supply",
  a: { time: 1, price: 1 },
  b: { time: 2, price: 2 },
};

describe("which chart draws a tool", () => {
  it("gives shared tools to Vela and keeps the rest", () => {
    expect(velaToolFor("trend")).toBe("trendline");
    expect(velaToolFor("vela:gartley")).toBe("gartley");
    for (const t of ["cursor", "eraser", "measure", "supply", "long", "short"] as const)
      expect(velaToolFor(t)).toBeNull();
  });
});

describe("saving what Vela draws", () => {
  it("keeps our drawings and the order, and drops what was deleted", () => {
    const first = mergeDocs([supply], [doc("1", "trendline", 2), doc("2", "hline", 1)], false);
    expect(first.map((d) => d.id)).toEqual(["s", "1", "2"]);
    const next = mergeDocs(first, [doc("2", "hline", 1), doc("3", "ray", 2)], false);
    expect(next.map((d) => d.id)).toEqual(["s", "2", "3"]);
  });
  it("gives Vela back the same records", () => {
    const docs = [doc("1", "gartley", 5), doc("2", "text", 1, { text: { value: "hi" } })];
    expect(toDocs(mergeDocs([], docs, false), false)).toEqual(docs);
  });
  it("hiding everything for now doesn't mark each drawing hidden", () => {
    const list = mergeDocs([], [doc("1", "ray", 2)], false);
    const shown = toDocs(list, true);
    expect(shown[0].visible).toBe(false);
    expect(mergeDocs(list, shown, true)[0].hidden).toBeUndefined();
  });
  it("moves every point of a pasted copy", () => {
    const [d] = mergeDocs([], [doc("1", "trendline", 2)], false);
    const copy = placeCopy(d, { time: d.a.time + 50, price: 20 }) as VelaDrawing;
    expect(copy.doc.anchors).toEqual([
      { time: 150_000, price: 20 },
      { time: 151_000, price: 22 },
    ]);
    expect(toDocs([copy], false)[0].id).toBe(copy.id);
  });
  it("ignores a damaged entry", () => {
    expect(toDocs([{ id: "x", type: "vela" } as Drawing], false)).toEqual([]);
  });
});

describe("the same drawing on a chart our layer draws", () => {
  const own = (type: string, n: number) =>
    asOwn(mergeDocs([], [doc("1", type, n)], false)[0] as VelaDrawing);
  it("converts lines, shapes and patterns", () => {
    expect(own("trendline", 2)).toMatchObject({
      type: "trend",
      a: { time: 100, price: 10 },
      b: { time: 101, price: 11 },
      color: "#38c0fd",
      width: 2,
      dash: "dashed",
    });
    expect(own("parallelchannel", 3)).toMatchObject({ type: "channel", c: { price: 12 } });
    expect(own("hline", 1)).toMatchObject({ type: "hline" });
    expect(own("headshoulders", 7)).toMatchObject({ type: "hs" });
  });
  it("leaves out tools only Vela has", () => {
    expect(own("gartley", 5)).toBeNull();
    expect(toolOf(mergeDocs([], [doc("1", "gartley", 5)], false)[0])).toBe("vela:gartley");
  });
});
