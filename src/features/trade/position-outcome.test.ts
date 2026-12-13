import { describe, expect, it } from "vitest";
import {
  outcomeMove,
  positionOutcome,
  type OutcomeBar,
  type PositionBox,
} from "./position-outcome";

const H = 3600;
/** One candle an hour from t=0: [high, low, close]. */
const bars = (...hlc: [number, number, number][]): OutcomeBar[] =>
  hlc.map(([high, low, close], i) => ({ time: i * H, high, low, close }));
/** A long from 100 at t=0, stop 90, target 120, box 10 hours wide. */
const long = (more: Partial<PositionBox> = {}): PositionBox => ({
  type: "long",
  a: { time: 0, price: 100 },
  b: { time: 10 * H },
  sl: 90,
  tp: 120,
  ...more,
});

describe("positionOutcome", () => {
  it("reaches the target", () => {
    const r = positionOutcome(long(), bars([101, 99, 100], [110, 100, 108], [121, 107, 119]));
    expect(r).toEqual({ status: "target", entryTime: 0, exitTime: 2 * H, exitPrice: 120 });
  });

  it("reaches the stop", () => {
    const r = positionOutcome(long(), bars([101, 99, 100], [100, 89, 91]));
    expect(r).toMatchObject({ status: "stop", exitTime: H, exitPrice: 90 });
  });

  it("waits until price comes back to the entry", () => {
    const r = positionOutcome(long(), bars([105, 102, 104], [104, 99, 101], [121, 100, 120]));
    expect(r).toMatchObject({ status: "target", entryTime: H });
    expect(positionOutcome(long(), bars([105, 102, 104], [108, 103, 107]))).toEqual({
      status: "waiting",
    });
  });

  it("counts the stop when one candle touched both", () => {
    expect(positionOutcome(long(), bars([125, 85, 100]))).toMatchObject({ status: "stop" });
  });

  it("is open while the box runs past the newest candle, ended when it doesn't", () => {
    const candles = bars([101, 99, 100], [105, 98, 103]);
    expect(positionOutcome(long(), candles)).toMatchObject({
      status: "open",
      exitTime: H,
      exitPrice: 103,
    });
    // The box ends at the second candle; a third candle exists after it.
    const later = bars([101, 99, 100], [105, 98, 103], [104, 100, 102]);
    expect(positionOutcome(long({ b: { time: H } }), later)).toMatchObject({
      status: "ended",
      exitTime: H,
      exitPrice: 103,
    });
  });

  it("ignores candles outside the box", () => {
    const r = positionOutcome(
      long({ a: { time: H, price: 100 }, b: { time: 2 * H } }),
      bars([130, 80, 100], [101, 99, 100], [102, 99, 101], [125, 99, 124]),
    );
    expect(r).toMatchObject({ status: "ended", entryTime: H, exitTime: 2 * H });
  });

  it("works for shorts", () => {
    const short: PositionBox = {
      type: "short",
      a: { time: 0, price: 100 },
      b: { time: 10 * H },
      sl: 110,
      tp: 80,
    };
    expect(positionOutcome(short, bars([101, 99, 100], [100, 79, 81]))).toMatchObject({
      status: "target",
      exitPrice: 80,
    });
    expect(positionOutcome(short, bars([101, 99, 100], [111, 99, 109]))).toMatchObject({
      status: "stop",
      exitPrice: 110,
    });
    expect(outcomeMove(short, 80)).toBe(20);
    expect(outcomeMove(long(), 90)).toBe(-10);
  });
});
