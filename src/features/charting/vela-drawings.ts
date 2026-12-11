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
import type { Drawing, DrawingPoint, VelaDrawing } from "@/features/trade/drawings-store";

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

/** A saved entry -> Vela's record. Hidden and locked are ours to keep: the object tree sets them. */
export function toDocs(list: Drawing[], allHidden: boolean): VelaDoc[] {
  return list
    .filter((d): d is VelaDrawing => d.type === "vela" && Array.isArray(d.doc?.anchors))
    .map((d) => ({
      ...d.doc,
      id: d.id,
      locked: !!d.locked,
      visible: !d.hidden && !allHidden,
    }));
}

const point = (a: { time: number; price: number }): DrawingPoint => ({
  time: a.time / 1000,
  price: a.price,
});

/** The saved list after a change on the chart: Vela's drawings replaced, ours left alone. */
export function mergeDocs(list: Drawing[], docs: VelaDoc[], allHidden: boolean): Drawing[] {
  const fresh = new Map(docs.map((d) => [d.id, d]));
  const entry = (doc: VelaDoc, before?: Drawing): VelaDrawing => {
    const hidden = allHidden ? before?.hidden : !doc.visible;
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
    };
  };
  const out: Drawing[] = [];
  for (const d of list) {
    if (d.type !== "vela") out.push(d);
    else {
      const doc = fresh.get(d.id);
      if (doc) out.push(entry(doc, d));
      fresh.delete(d.id);
    }
  }
  for (const doc of fresh.values()) out.push(entry(doc));
  return out;
}

const PATTERNS = new Set(["xabcd", "abcd", "hs"]);
const THREE = new Set(
  "channel flat disjoint pitchfork schiff mschiff fibext fibchannel rotrect triangle arc curve".split(
    " ",
  ),
);
const TWO = new Set(
  "trend ray infoline extended angle regression fib fibtime fibfan fibcircle fibarc arrow rect circle ellipse callout pricenote gannbox gannsquare gannfan dprange vprofile".split(
    " ",
  ),
);

/**
 * The same drawing in our own words, for charts our layer draws: the classic
 * chart, Hunt and the journal's pictures. Null when only Vela has the tool.
 */
export function asOwn(d: VelaDrawing): Drawing | null {
  const type = OUR_TOOL.get(d.doc?.type);
  const points = (d.doc?.anchors ?? []).map(point);
  const [a, b, c] = points;
  if (!type || !a) return null;
  const { lineWidth, lineStyle } = d.doc.style ?? {};
  const look = {
    id: d.id,
    a,
    ...(d.color ? { color: d.color.slice(0, 7) } : {}),
    ...(typeof lineWidth === "number" ? { width: lineWidth } : {}),
    ...(lineStyle === "dashed" || lineStyle === "dotted"
      ? { dash: lineStyle as "dashed" | "dotted" }
      : {}),
    ...(d.hidden ? { hidden: true } : {}),
    ...(d.locked ? { locked: true } : {}),
    ...(d.label ? { label: d.label } : {}),
  };
  const text = d.label ?? "";
  if (type === "brush" || type === "highlighter" || type === "path" || type === "polyline")
    return points.length > 1 ? { ...look, type, points } : null;
  if (type === "text" || type === "note") return { ...look, type, text, label: undefined };
  if (PATTERNS.has(type)) return { ...look, type, points } as Drawing;
  if (THREE.has(type)) return b && c ? ({ ...look, type, b, c } as Drawing) : null;
  if (TWO.has(type))
    return b
      ? ({ ...look, type, b, ...(type === "callout" ? { text, label: undefined } : {}) } as Drawing)
      : null;
  if (points.length === 1) return { ...look, type } as Drawing; // one-click lines and marks
  return null; // Elliott waves: Vela's start at wave 1, ours at 0
}

/** A whole list for our own layer. */
export const asOwnList = (list: Drawing[]): Drawing[] =>
  list.flatMap((d) => (d.type === "vela" ? (asOwn(d) ?? []) : [d]));
