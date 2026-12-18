/**
 * Which lines the chart shows in Analysis mode, and which can be dragged.
 *
 * Analysis mode is for reading the chart, so nothing done there may change a
 * trade: your open trades' stops and targets still show, but are locked. The
 * order ticket's draft lines are left out (there is no ticket). Price alerts
 * stay movable: they're part of analysing, and never touch a trade.
 */
import type { ChartLine } from "./components/trade-chart";

export function analysisLines(lines: ChartLine[]): ChartLine[] {
  return lines
    .filter((l) => !l.id.startsWith("ticket-"))
    .map((l) => (l.kind === "alert" ? l : { ...l, onMove: undefined, onRemove: undefined }));
}
