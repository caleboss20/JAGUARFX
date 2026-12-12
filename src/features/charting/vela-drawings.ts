/**
 * Our drawing tools, drawn by Vela.
 *
 * When Vela draws the chart, most icons in our tool column switch on Vela's
 * own tool. What you draw is still saved in our drawings list, as a "vela"
 * entry holding Vela's record (see drawings-store.ts). So undo, the object
 * tree, copy and paste, delete, cloud save and the journal all keep working
 * from one list, whichever chart drew the line.
 *
 * A few tools have no Vela version (supply and demand zones, premium and
 * discount, ghost feed...) and the long and short boxes feed the order panel,
 * so those stay with our own drawing layer.
 */
import type { DrawTool } from "@/features/trade/components/drawing-layer";
import {
  visibleOn,
  type Drawing,
  type DrawingPoint,
  type VelaDrawing,
} from "@/features/trade/drawings-store";

/** A tool only Vela has, e.g. "vela:gartley". */
export type VelaOnlyTool = `vela:${string}`;
export type ChartTool = DrawTool | VelaOnlyTool;

/** Our tool -> Vela's. Tools missing here are drawn by our own layer. */
const VELA_TOOL: Partial<Record<DrawTool, string>> = {
  trend: "trendline",
  ray: "ray",
  infoline: "infoline",
  extended: "extendedline",
  angle: "trendangle",
  hline: "hline",
  hray: "hray",
  vline: "vline",
  cross: "crossline",
  channel: "parallelchannel",
  regression: "regressionchannel",
  flat: "flattopbottom",
  disjoint: "disjointchannel",
  pitchfork: "pitchfork",
  schiff: "schiffpitchfork",
  mschiff: "modifiedschiffpitchfork",
  fib: "fibretracement",
  fibext: "fibextensiontrend",
  fibchannel: "fibchannel",
  fibtime: "fibtimezones",
  fibfan: "fibspeedfan",
  fibcircle: "fibcircles",
  fibarc: "fibarcs",
  brush: "freehand",
  highlighter: "highlighter",
  arrow: "arrow",
  arrowup: "arrowmarkup",
  arrowdown: "arrowmarkdown",
  rect: "box",
  rotrect: "rotatedrect",
  path: "path",
  circle: "circle",
  ellipse: "ellipse",
  polyline: "polyline",
  triangle: "triangle",
  arc: "arc",
  curve: "curve",
  text: "text",
  note: "note",
  callout: "callout",
  pricelabel: "pricelabel",
  pricenote: "pricenote",
  flag: "flagmark",
  xabcd: "xabcd",
  abcd: "abcd",
  hs: "headshoulders",
  elliott5: "elliottimpulse",
  elliottabc: "elliottcorrection",
  gannbox: "gannbox",
  gannsquare: "gannsquare",
  gannfan: "gannfan",
  dprange: "datepricerange",
  vwap: "anchoredvwap",
  vprofile: "fixedrangevp",
};
const OUR_TOOL = new Map(Object.entries(VELA_TOOL).map(([ours, theirs]) => [theirs, ours]));

/** Vela's tool for an icon, or null when our own layer draws it. */
export function velaToolFor(tool: ChartTool): string | null {
  if (tool.startsWith("vela:")) return tool.slice(5);
  return VELA_TOOL[tool as DrawTool] ?? null;
}

/** The icon that makes this drawing. */
export function toolOf(d: Drawing): ChartTool {
  if (d.type !== "vela") return d.type;
  return (OUR_TOOL.get(d.doc.type) as DrawTool | undefined) ?? `vela:${d.doc.type}`;
}

/** Vela's record of one drawing. Times are in milliseconds. */
export type VelaDoc = {
  id: string;
  type: string;
  paneId: string;
  anchors: { time: number; price: number }[];
  style: Record<string, unknown>;
  text?: Record<string, unknown>;
  locked: boolean;
  visible: boolean;
} & Record<string, unknown>;

/**
 * A saved entry -> Vela's record. Hidden, locked and the timeframes it shows
 * on are ours to keep: the object tree and the settings set them. `interval`
 * is the chart's timeframe (a drawing set to other timeframes is hidden).
 */
export function toDocs(list: Drawing[], allHidden: boolean, interval?: string): VelaDoc[] {
  return list
    .filter((d): d is VelaDrawing => d.type === "vela" && Array.isArray(d.doc?.anchors))
    .map((d) => ({
      ...d.doc,
      id: d.id,
      locked: !!d.locked,
      visible: visibleOn(d, interval) && !allHidden,
    }));
}

const point = (a: { time: number; price: number }): DrawingPoint => ({
  time: a.time / 1000,
  price: a.price,
});

/**
 * The saved list after a change on the chart: Vela's drawings replaced, ours
 * left alone. `held` is what Vela had on the chart before the change: only
 * those can have been deleted. A drawing Vela couldn't read (its version no
 * longer knows the tool, or the record is odd) stays saved.
 */
export function mergeDocs(
  list: Drawing[],
  docs: VelaDoc[],
  allHidden: boolean,
  held: ReadonlySet<string>,
  opts: {
    /** The chart's timeframe. */
    interval?: string;
    /** Timeframes a NEW drawing shows on (your "new drawings" setting). */
    newIntervals?: string[];
  } = {},
): Drawing[] {
  const fresh = new Map(docs.map((d) => [d.id, d]));
  const entry = (doc: VelaDoc, before?: Drawing): VelaDrawing => {
    // Vela shows a drawing set to other timeframes as invisible: that isn't
    // you hiding it, so its own hidden flag stays as it was.
    const offHere = before && !visibleOn({ intervals: before.intervals }, opts.interval);
    const hidden = allHidden || offHere ? before?.hidden : !doc.visible;
    const intervals = before ? before.intervals : opts.newIntervals;
    const label = typeof doc.text?.value === "string" ? doc.text.value.trim() : "";
    const color = doc.style?.lineColor;
    return {
      id: doc.id,
      type: "vela",
      a: doc.anchors[0] ? point(doc.anchors[0]) : { time: 0, price: 0 },
      doc,
      ...(typeof color === "string" && color ? { color } : {}),
      ...(label ? { label } : {}),
      ...(hidden ? { hidden: true } : {}),
      ...(doc.locked ? { locked: true } : {}),
      ...(intervals ? { intervals } : {}),
    };
  };
  const out: Drawing[] = [];
  for (const d of list) {
    if (d.type !== "vela") out.push(d);
    else {
      const doc = fresh.get(d.id);
      if (doc) out.push(entry(doc, d));
      else if (!held.has(d.id)) out.push(d);
      fresh.delete(d.id);
    }
  }
  for (const doc of fresh.values()) out.push(entry(doc));
  return out;
}
