import { describe, expect, it } from "vitest";
import {
  breakAt,
  huntLevels,
  isPicture,
  makePictureSetup,
  learnedMin,
  makeSetup,
  matchSetup,
  onePerMoment,
  MIN_SCORE_SHAPE,
  recordLine,
  resolveShadow,
  setupRecord,
  shapeScore,
  sweepAt,
  type Bar,
  freshPrey,
  lastTimeLabel,
  type HuntMatch,
  type HuntSetup,
} from "./hunt";

/** Candles from a list of closes (small wicks). */
function bars(closes: number[], start = 0): Bar[] {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { t: start + i * 60_000, o, h: Math.max(o, c) + 0.2, l: Math.min(o, c) - 0.2, c };
  });
}

/** A climb to 110, then a candle that pokes to 115 and closes back at 108. */
function sweepHigh(scale = 1, start = 0): Bar[] {
  const up = Array.from({ length: 30 }, (_, i) => (100 + (i % 10)) * scale);
  const list = bars(up, start);
  const last = list.at(-1)!;
  list.push({ t: last.t + 60_000, o: last.c, h: 115 * scale, l: 107 * scale, c: 108 * scale });
  return list;
}

describe("sweepAt", () => {
  it("spots a poke above the recent high that closes back below", () => {
    const b = sweepHigh();
    expect(sweepAt(b, b.length - 1)?.trigger).toBe("sweep-high");
  });
  it("is not a sweep when price closes above the high (a breakout)", () => {
    const b = sweepHigh();
    b[b.length - 1] = { ...b.at(-1)!, c: 114 };
    expect(sweepAt(b, b.length - 1)).toBeNull();
  });
});

describe("shapeScore", () => {
  it("scores the same shape at another price level near 100", () => {
    expect(shapeScore(sweepHigh(), sweepHigh(30))).toBeGreaterThan(95);
  });
  it("scores an opposite shape low", () => {
    const up = bars(Array.from({ length: 30 }, (_, i) => 100 + i));
    const down = bars(Array.from({ length: 30 }, (_, i) => 130 - i));
    expect(shapeScore(up, down)).toBe(0);
  });
});

describe("makeSetup + matchSetup", () => {
  it("remembers a sweep of the high as a short and matches it again later", () => {
    const past = sweepHigh();
    const setup = makeSetup({
      bars: past,
      index: past.length - 1,
      symbol: "BTCUSDT",
      interval: "5m",
      source: "missed",
      now: 1,
    })!;
    expect(setup.trigger).toBe("sweep-high");
    expect(setup.direction).toBe("short");
    expect(setup.name).toBe("Sweep of the high, short");
    // Same story at a different price, weeks later
    const live = sweepHigh(2, 9_000_000);
    expect(matchSetup(setup, live)?.score).toBeGreaterThan(90);
    // No sweep on the live chart: no match, however alike the shape
    const calm = live.slice(0, -1);
    expect(matchSetup(setup, calm)).toBeNull();
  });
});

describe("huntLevels + resolveShadow", () => {
  const setup = makeSetup({
    bars: sweepHigh(),
    index: 30,
    symbol: "BTCUSDT",
    interval: "5m",
    source: "chart",
    now: 1,
  })!;
  it("puts a short's stop above the sweep and its target at least 2R below", () => {
    const live = sweepHigh();
    const l = huntLevels(setup, live, 108);
    expect(l.side).toBe("sell");
    expect(l.stop).toBeGreaterThan(115);
    expect(l.target).toBeLessThan(108 - 2 * (l.stop - 108) + 0.001);
  });
  it("scores a missed win when price reaches the target first, a good skip on the stop", () => {
    const m = { entry: 100, stop: 102, target: 96 };
    const down = bars([99, 98, 97, 95.5]);
    expect(resolveShadow(m, "short", down)).toEqual({ outcome: "win", r: 2 });
    const up = bars([101, 103]);
    expect(resolveShadow(m, "short", up)?.outcome).toBe("loss");
    expect(resolveShadow(m, "short", bars([100, 100.5]))).toBeNull();
  });
});

describe("Hunt learns per setup", () => {
  const setup = { id: "s1", trigger: "shape" } as unknown as HuntSetup;
  const mk = (score: number, extra: Partial<HuntMatch>) =>
    ({
      id: `m${score}${Math.random()}`,
      setupId: "s1",
      score,
      status: "new",
      ...extra,
    }) as HuntMatch;

  it("keeps the standard bar with too few results", () => {
    expect(learnedMin(setup, [mk(85, { outcome: "loss", r: -1 })])).toBe(MIN_SCORE_SHAPE);
  });

  it("raises the bar when weaker lookalikes lost", () => {
    const ms = [
      mk(83, { outcome: "loss", r: -1 }),
      mk(84, { status: "not" }),
      mk(85, { outcome: "loss", r: -1 }),
      mk(90, { outcome: "win", r: 2 }),
      mk(91, { outcome: "win", r: 2 }),
      mk(93, { outcome: "win", r: 2 }),
    ];
    const min = learnedMin(setup, ms);
    expect(min).toBeGreaterThan(85);
    expect(min).toBeLessThanOrEqual(90);
  });

  it("widens a little when every result is good", () => {
    const ms = [83, 84, 86, 88, 90].map((s) => mk(s, { outcome: "win", r: 1.5 }));
    expect(learnedMin(setup, ms)).toBe(MIN_SCORE_SHAPE - 4);
  });

  it("summarises the record", () => {
    const rec = setupRecord([
      mk(85, { outcome: "win", r: 2 }),
      mk(86, { outcome: "loss", r: -1 }),
      mk(87, { status: "same" }),
    ]);
    expect(rec).toMatchObject({ spotted: 3, wins: 1, losses: 1, same: 1 });
    expect(recordLine(rec)).toBe("1 of 2 reached the target (50%), average +0.5R");
  });
});

describe("one prey per moment", () => {
  const s = (id: string, direction: "long" | "short") =>
    ({ id, direction }) as unknown as HuntSetup;
  const m = (id: string, setupId: string, score: number, time = 1) =>
    ({ id, setupId, score, time, symbol: "BTCUSDT", interval: "1m" }) as HuntMatch;
  const setups = [s("a", "long"), s("b", "long"), s("c", "short")];
  it("keeps the closest of several setups on the same candle", () => {
    const out = onePerMoment([m("1", "a", 64), m("2", "b", 72), m("3", "c", 70)], [], setups);
    expect(out.map((x) => x.id).sort()).toEqual(["2", "3"]);
  });
  it("never shows the same candle twice", () => {
    expect(onePerMoment([m("4", "b", 90)], [m("1", "a", 64)], setups)).toEqual([]);
    expect(onePerMoment([m("5", "b", 90, 2)], [m("1", "a", 64)], setups)).toHaveLength(1);
  });
});

describe("setups from a picture", () => {
  const pic = (trigger: "sweep-high" | "break-high", direction: "long" | "short") =>
    makePictureSetup({
      image: "data:image/jpeg;base64,AAAA",
      symbol: "BTCUSDT",
      interval: "15m",
      trigger,
      direction,
      now: 5,
    });

  it("keeps the picture and names it from what you picked", () => {
    const s = pic("sweep-high", "short");
    expect(s.source).toBe("picture");
    expect(s.bars).toEqual([]);
    expect(s.name).toBe("Sweep of the high, short");
    expect(isPicture(s)).toBe(true);
  });

  it("matches on the event alone, at any shape", () => {
    const s = pic("sweep-high", "short");
    const live = sweepHigh(3, 1_000_000);
    const m = matchSetup(s, live);
    expect(m).not.toBeNull();
    expect(m?.level).toBeCloseTo(109 * 3 + 0.2);
    expect(matchSetup(s, live.slice(0, -1))).toBeNull();
  });

  it("a break of the high needs a close above it", () => {
    const s = pic("break-high", "long");
    const b = sweepHigh();
    expect(matchSetup(s, b)).toBeNull(); // closed back below: a sweep, not a break
    b[b.length - 1] = { ...b.at(-1)!, c: 114 };
    expect(breakAt(b, b.length - 1)?.trigger).toBe("break-high");
    expect(matchSetup(s, b)).not.toBeNull();
  });
});

describe("Hunt on the chart", () => {
  const setup = { id: "s", direction: "short", movePct: 1.6 } as HuntSetup;
  const match = {
    id: "m",
    setupId: "s",
    symbol: "BTCUSDT",
    interval: "5m",
    status: "new",
    firedAt: 1_000_000,
  } as HuntMatch;
  it("finds a match fresh on this chart, and only that", () => {
    expect(freshPrey([match], [setup], "BTCUSDT", "5m", 300_000, 1_100_000)?.setup).toBe(setup);
    expect(freshPrey([match], [setup], "ETHUSDT", "5m", 300_000, 1_100_000)).toBeNull();
    expect(freshPrey([match], [setup], "BTCUSDT", "5m", 300_000, 1_000_000 + 700_000)).toBeNull();
    expect(
      freshPrey([{ ...match, status: "let-go" }], [setup], "BTCUSDT", "5m", 300_000, 1_100_000),
    ).toBeNull();
  });
  it("says how price went last time", () => {
    expect(lastTimeLabel(setup)).toBe("Last time −1.6%");
    expect(lastTimeLabel({ direction: "long", movePct: 2 })).toBe("Last time +2%");
    expect(lastTimeLabel({ direction: "long", avoid: true })).toBe("Careful: last time");
  });
});
