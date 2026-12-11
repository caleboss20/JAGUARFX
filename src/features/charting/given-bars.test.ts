import { describe, expect, it } from "vitest";
import type { VelaBar } from "./bars";
import { GivenBars, nextBars } from "./given-bars";

const bar = (time: number, close = 10): VelaBar => ({
  time,
  open: 10,
  high: 12,
  low: 9,
  close,
  volume: 1,
});
const bars = [1, 2, 3, 4].map((t) => bar(t * 1000));
const times = (list: { time: number }[]) => list.map((b) => b.time / 1000);

describe("candles handed to the chart", () => {
  it("waits for the candles, then gives only those", async () => {
    const given = new GivenBars("BTCUSDT");
    const load = given.feed.load({ symbol: "BTCUSDT" });
    given.set(bars.slice(0, 2));
    expect(times(await load)).toEqual([1, 2]);
  });

  it("keeps candles added while the chart was still loading", async () => {
    const given = new GivenBars("BTCUSDT");
    given.set(bars.slice(0, 2));
    await given.feed.load({ symbol: "BTCUSDT" });
    given.add(bars[2]);
    given.add(bars[3]);
    const got: VelaBar[] = [];
    given.feed.subscribe({ symbol: "BTCUSDT" }, (b) => got.push(b as VelaBar));
    expect(times(got)).toEqual([2, 3, 4]);
    given.add(bar(4000, 11));
    expect(got.at(-1)!.close).toBe(11);
    given.add(bars[0]); // older than the newest: left out
    expect(got.at(-1)!.time).toBe(4000);
  });

  it("gives nothing for other markets", async () => {
    const given = new GivenBars("BTCUSDT");
    given.set(bars);
    expect(await given.feed.load({ symbol: "ETHUSDT" })).toEqual([]);
  });
});

describe("revealing candles", () => {
  const now = { key: "a", bars, shown: 2 };
  it("adds one more candle", () => {
    expect(times(nextBars(now, "a", bars, 3)!)).toEqual([3]);
    expect(nextBars(now, "a", bars, 2)).toEqual([]);
  });
  it("updates a candle that grew, then adds the next", () => {
    const grown = [bars[0], bar(2000, 11), bars[2]];
    expect(nextBars(now, "a", grown, 3)!.map((b) => b.close)).toEqual([11, 10]);
  });
  it("starts over after a jump, a step back or another market", () => {
    expect(nextBars(null, "a", bars, 2)).toBeNull();
    expect(nextBars(now, "a", bars, 4)).toBeNull();
    expect(nextBars(now, "a", bars, 1)).toBeNull();
    expect(nextBars(now, "b", bars, 3)).toBeNull();
    expect(nextBars(now, "a", bars.slice(1), 2)).toBeNull();
  });
});
