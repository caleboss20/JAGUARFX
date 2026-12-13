/**
 * Trading sessions along the bottom of the chart: three thin lines (Asia,
 * London, New York) under the candles, each lit while its session is open,
 * with the session's name where it starts. London and New York overlap
 * 12:00-16:00 UTC, so both lines show then. Like TradingView's session
 * indicator, but quiet: a few pixels high, so the chart stays clean.
 *
 * Hours come from the plan's SESSION_HOURS (UTC). Only on timeframes of one
 * hour or less, where a session is wider than a candle. Painted behind the
 * candles, so it never covers them. Pure geometry is in sessionsAt().
 */
import type { CandleSeries, ChartApi } from "@/features/charting/chart-api";
import { SESSION_HOURS, SESSIONS, type SessionName } from "@/features/plan/plan-rules";

/** Height of one session line, and the gap between lines (CSS px). */
const LANE_PX = 3;
const GAP_PX = 2;
/** Space kept under the lines, above the time axis (CSS px). */
const BOTTOM_PX = 4;
/** A session's name is written only where its block is at least this wide (CSS px). */
const LABEL_MIN_PX = 46;
/**
 * Names start at least this far from the chart's left edge (CSS px): the Vela
 * logo sits in that corner (its licence needs it visible), and a session that
 * began off screen would otherwise have its name cut in half ("ondon").
 */
const LOGO_CLEAR_PX = 48;
/** Longest timeframe that shows sessions. */
const MAX_BAR_MS = 3_600_000;

/** Which sessions are open at this moment (UTC hours). */
export function sessionsAt(ms: number): SessionName[] {
  const h = new Date(ms).getUTCHours();
  return SESSIONS.filter((s) => h >= SESSION_HOURS[s][0] && h < SESSION_HOURS[s][1]);
}

/** Space between two session names on the same row (CSS px). */
const LABEL_GAP_PX = 8;

/**
 * Where a session's name goes (CSS px), or null if its visible block can't
 * hold it. Names share one row, so `taken` lists the [left, right] spans of
 * names already written: a name moves right past them rather than overlap
 * (London and New York both start at the left edge when both began off screen).
 */
export function sessionLabelX(
  blockStart: number,
  blockEnd: number,
  width = 0,
  taken: readonly (readonly [number, number])[] = [],
): number | null {
  let x = Math.max(blockStart, LOGO_CLEAR_PX) + 2;
  for (const [left, right] of [...taken].sort((a, b) => a[0] - b[0]))
    if (x < right + LABEL_GAP_PX && x + width > left - LABEL_GAP_PX) x = right + LABEL_GAP_PX;
  return blockEnd - x >= Math.max(LABEL_MIN_PX, width) ? x : null;
}

export type SessionColors = Record<SessionName, string> & { text: string };

export class SessionBands {
  private on = false;
  private barMs = 0;
  private colors: SessionColors | null = null;
  private redraw: () => void;

  constructor(
    private chart: ChartApi,
    private candles: CandleSeries,
  ) {
    this.redraw = candles.drawBehind((g, ratio) => this.draw(g, ratio));
  }

  set(on: boolean, barMs: number, colors: SessionColors) {
    this.on = on;
    this.barMs = barMs;
    this.colors = colors;
    this.redraw();
  }

  private draw(g: CanvasRenderingContext2D, ratio: number) {
    const colors = this.colors;
    if (!this.on || !colors || !this.barMs || this.barMs > MAX_BAR_MS) return;
    const ts = this.chart.timeScale();
    const range = ts.getVisibleLogicalRange();
    if (!range) return;
    const data = this.candles.data();
    const from = Math.max(0, Math.floor(range.from) - 1);
    const to = Math.min(data.length - 1, Math.ceil(range.to));
    const spacing = ts.spacing();
    // The bottom of the price area: the canvas minus the time axis under it.
    const floor = g.canvas.height - (ts.height() + BOTTOM_PX) * ratio;
    const laneTop = (i: number) =>
      floor - (SESSIONS.length - i) * (LANE_PX + GAP_PX) * ratio + GAP_PX * ratio;

    g.save();
    g.font = `500 ${9 * ratio}px ui-sans-serif, system-ui, sans-serif`;
    g.textBaseline = "bottom";
    const taken: [number, number][] = [];
    SESSIONS.forEach((session, lane) => {
      let blockStart: number | null = null;
      const y = laneTop(lane);
      for (let i = from; i <= to + 1; i++) {
        const open = i <= to && sessionsAt(data[i].time * 1000).includes(session);
        const x = i <= to ? ts.logicalToCoordinate(i) : null;
        if (open && x !== null) {
          // Whole pixels, edge to edge, so neighbouring candles join into one line.
          const a = Math.round((x - spacing / 2) * ratio);
          const b = Math.round((x + spacing / 2) * ratio);
          g.fillStyle = colors[session];
          g.fillRect(a, y, b - a, LANE_PX * ratio);
          blockStart ??= x - spacing / 2;
        }
        if (!open && blockStart !== null) {
          const end = (ts.logicalToCoordinate(i - 1) ?? blockStart) + spacing / 2;
          const width = g.measureText(session).width / ratio;
          const labelX = sessionLabelX(blockStart, end, width, taken);
          if (labelX !== null) {
            taken.push([labelX, labelX + width]);
            g.fillStyle = colors.text;
            g.fillText(session, labelX * ratio, laneTop(0) - 2 * ratio);
          }
          blockStart = null;
        }
      }
    });
    g.restore();
  }
}
