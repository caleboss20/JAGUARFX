/**
 * What happened to a long / short position box on the chart (TradingView's
 * position tool): replays the candles inside the box so the drawing can show
 * the trade's path, and update it live while you drag the box around.
 *
 *   waiting  price never came back to the entry inside the box: no trade
 *   open     entered, and the box runs past the newest candle: still running
 *   target   entered, then reached the target first
 *   stop     entered, then reached the stop first
 *   ended    entered, but the box ends before either was reached
 *            (the trade is closed at the last candle inside the box)
 *
 * Rules, cautious like the rest of Jaguar:
 *   - the trade starts on the first candle (at or after the box's left edge)
 *     whose range includes the entry price
 *   - if one candle touched both the stop and the target, the stop counts
 *     (we can't see inside a candle); the entry candle counts too
 *   - candles past the box's right edge don't count
 *
 * Times are the chart's (seconds), like DrawingPoint. Pure, tested in
 * position-outcome.test.ts; drawn by drawing-layer.tsx.
 */

export type PositionBox = {
  type: "long" | "short";
  a: { time: number; price: number };
  b: { time: number };
  sl: number;
  tp: number;
};

export type OutcomeBar = { time: number; high: number; low: number; close: number };

export type PositionOutcome =
  | { status: "waiting" }
  | {
      status: "open" | "target" | "stop" | "ended";
      /** When the entry was reached. */
      entryTime: number;
      /** Where the path ends: the hit, the box's last candle, or the newest candle (open). */
      exitTime: number;
      exitPrice: number;
    };

export function positionOutcome(box: PositionBox, bars: readonly OutcomeBar[]): PositionOutcome {
  const entry = box.a.price;
  const start = Math.min(box.a.time, box.b.time);
  const end = Math.max(box.a.time, box.b.time);
  const long = box.type === "long";
  const inBox = bars.filter((c) => c.time >= start && c.time <= end);

  const first = inBox.findIndex((c) => c.low <= entry && c.high >= entry);
  if (first < 0) return { status: "waiting" };
  const entryTime = inBox[first].time;

  for (let i = first; i < inBox.length; i++) {
    const c = inBox[i];
    const hitStop = long ? c.low <= box.sl : c.high >= box.sl;
    const hitTarget = long ? c.high >= box.tp : c.low <= box.tp;
    if (hitStop) return { status: "stop", entryTime, exitTime: c.time, exitPrice: box.sl };
    if (hitTarget) return { status: "target", entryTime, exitTime: c.time, exitPrice: box.tp };
  }

  const last = inBox[inBox.length - 1];
  const newest = bars[bars.length - 1];
  // The box reaches past the newest candle: the trade is still running.
  const running = !!newest && end > newest.time;
  return {
    status: running ? "open" : "ended",
    entryTime,
    exitTime: last.time,
    exitPrice: last.close,
  };
}

/** Money made per unit, with the sign of the result (positive = profit). */
export function outcomeMove(box: PositionBox, exitPrice: number): number {
  return (exitPrice - box.a.price) * (box.type === "long" ? 1 : -1);
}
