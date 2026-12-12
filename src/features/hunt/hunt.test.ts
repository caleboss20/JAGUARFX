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
  REPEAT_BARS,
  pastReward,
  worthAlert,
  likelyWinRate,
  trustLine,
  whyQuiet,
  staleReason,
  STALE_MIN_DECIDED,
  STALE_QUIET_DAYS,
  quietLine,
  worthLine,
  stopFor,
  DEFAULT_STOP,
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
  });

  it("the same moment on the next candles isn't a new alert; much later it is", () => {
    const MIN = 60_000;
    // A sweep stays visible for a few candles: the next one is the same moment.
    expect(onePerMoment([m("5", "b", 90, 1 + MIN)], [m("1", "a", 64)], setups)).toEqual([]);
    expect(onePerMoment([m("6", "a", 90, 1 + 5 * MIN)], [m("1", "a", 64)], setups)).toEqual([]);
    // REPEAT_BARS candles later: a new moment.
    expect(
      onePerMoment([m("7", "a", 90, 1 + REPEAT_BARS * MIN)], [m("1", "a", 64)], setups),
    ).toHaveLength(1);
    // The other direction is a different moment.
    expect(onePerMoment([m("8", "c", 90, 1 + MIN)], [m("1", "a", 64)], setups)).toHaveLength(1);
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
    expect(lastTimeLabel(setup)).toBe("Last time down 1.6%");
    expect(lastTimeLabel({ direction: "long", movePct: 2 })).toBe("Last time up 2%");
    expect(lastTimeLabel({ direction: "long", avoid: true })).toBe("Careful: last time");
  });
});

describe("last time's reward, in R", () => {
  // A long from 100: the last 3 candles' low is 98, so the stop is just under 98
  // (risk about 2.05). Price then rises to 106 before ever touching the stop.
  const bar = (t: number, o: number, h: number, l: number, c: number) => ({ t, o, h, l, c });
  const before = [
    bar(1, 99, 100, 98, 99),
    bar(2, 99, 100, 98.5, 99.5),
    bar(3, 99.5, 100.5, 99, 100),
  ];
  const setupWith = (after: ReturnType<typeof bar>[]) => ({
    bars: [...before, ...after],
    at: 2,
    direction: "long" as const,
    source: "chart" as const,
  });

  it("counts the best move your way, measured against your stop", () => {
    const r = pastReward(
      setupWith([
        bar(4, 100, 103, 99.5, 102),
        bar(5, 102, 106, 101, 105),
        bar(6, 105, 105, 104, 104),
      ]),
    )!;
    // Default stop: just under your candle's low (99), with a tenth of an average candle as room.
    expect(r).toBeCloseTo(6 / (100 - (99 - 1 / 6)), 1); // about 5.1R
  });

  it("stops counting once the stop would have been hit", () => {
    // Candle 4 rises 1 point first, candle 5 hits the stop, then price flies: only the 1 point counts.
    const r = pastReward(
      setupWith([
        bar(4, 100, 101, 99.5, 100.5),
        bar(5, 100, 100.5, 97, 98),
        bar(6, 98, 110, 98, 109),
      ]),
    );
    expect(r).toBeCloseTo(1 / (100 - (99 - 1 / 6)), 1);
  });

  it("a candle that touches both the stop and a high counts as the stop (the careful reading)", () => {
    expect(
      pastReward(
        setupWith([
          bar(4, 100, 104, 97, 103),
          bar(5, 103, 106, 102, 105),
          bar(6, 105, 106, 104, 105),
        ]),
      ),
    ).toBe(0);
  });

  it("can't measure a picture", () => {
    expect(pastReward({ bars: [], at: 0, direction: "long", source: "picture" })).toBeUndefined();
  });
});

describe("which matches deserve an alert", () => {
  it("only those that went at least your minimum reward-to-risk last time", () => {
    expect(worthAlert({}, 3.1, 2)).toBe(true);
    expect(worthAlert({}, 2, 2)).toBe(true);
    expect(worthAlert({}, 1.4, 2)).toBe(false);
  });

  it("always warns about a setup you avoid, and can't judge a picture", () => {
    expect(worthAlert({ avoid: true }, 0.5, 3)).toBe(true);
    expect(worthAlert({}, undefined, 3)).toBe(true);
  });

  it("minimum 0 means every match", () => {
    expect(worthAlert({}, 0.2, 0)).toBe(true);
  });
});

describe("how sure Hunt can be", () => {
  it("rises with proof, never reaches 100%", () => {
    const at = (w: number, d: number) => Math.round(likelyWinRate(w, d)! * 100);
    expect(at(5, 5)).toBe(57);
    expect(at(10, 10)).toBe(72);
    expect(at(20, 20)).toBe(84);
    expect(at(100, 100)).toBe(96);
    expect(likelyWinRate(1000, 1000)!).toBeLessThan(1); // 99.6%: even 1,000 wins is no guarantee
    // The same 90% win rate means more with more history.
    expect(at(9, 10)).toBeLessThan(at(90, 100));
    expect(likelyWinRate(0, 0)).toBeUndefined();
  });

  it("says it in plain words", () => {
    expect(trustLine({ wins: 18, losses: 2 })).toBe(
      "Won 18 of 20 (90%). With this much history, likely at least 70%.",
    );
  });

  it("proved-only mode holds back a setup without enough proof", () => {
    const proof = (wins: number, decided: number) => ({ minLikely: 0.7, wins, decided });
    expect(worthAlert({}, 3, 2, proof(5, 5))).toBe(false); // 57%: not proved yet
    expect(worthAlert({}, 3, 2, proof(10, 10))).toBe(true); // 72%
    expect(worthAlert({ avoid: true }, 3, 2, proof(0, 0))).toBe(true); // a warning always shows
  });
});

describe("last time is measured over the setup's own style", () => {
  const bar = (t: number, c: number) => ({ t, o: c, h: c + 0.2, l: c - 0.2, c });
  // Three candles to set the stop, then a slow climb: +1 a candle for 40 candles.
  const bars = [
    bar(0, 100),
    bar(1, 100),
    bar(2, 100),
    ...Array.from({ length: 40 }, (_, i) => bar(3 + i, 101 + i)),
  ];
  const base = { bars, at: 2, direction: "long" as const, source: "chart" as const };

  it("a 15m day trade counts more candles than a 1m scalp", () => {
    const scalp = pastReward({ ...base, interval: "1m" })!;
    const day = pastReward({ ...base, interval: "15m" })!;
    expect(day).toBeGreaterThan(scalp);
  });
});

describe("why a match is held back", () => {
  const base = { setup: { direction: "long" as const }, minRR: 2, checkTrend: true };
  it("against the bigger trend comes first, then reward, then proof", () => {
    expect(whyQuiet({ ...base, pastR: 3, higherTrend: "down" })).toBe("trend");
    expect(whyQuiet({ ...base, pastR: 1, higherTrend: "up" })).toBe("reward");
    expect(whyQuiet({ ...base, pastR: 3, proof: { minLikely: 0.7, wins: 3, decided: 3 } })).toBe(
      "proof",
    );
    expect(whyQuiet({ ...base, pastR: 3, higherTrend: "sideways" })).toBeUndefined();
  });

  it("the trend check can be off, and a setup you avoid always warns", () => {
    expect(whyQuiet({ ...base, checkTrend: false, pastR: 3, higherTrend: "down" })).toBeUndefined();
    expect(
      whyQuiet({
        ...base,
        setup: { direction: "long", avoid: true },
        pastR: 0,
        higherTrend: "down",
      }),
    ).toBeUndefined();
  });

  it("outside the setup's sessions it's held back, inside it alerts", () => {
    const london = { direction: "long" as const, sessions: ["London" as const] };
    const tenUtc = Date.UTC(2026, 11, 9, 10);
    const twoUtc = Date.UTC(2026, 11, 9, 2);
    expect(whyQuiet({ ...base, setup: london, at: tenUtc, pastR: 3 })).toBeUndefined();
    expect(whyQuiet({ ...base, setup: london, at: twoUtc, pastR: 3 })).toBe("session");
    // No sessions picked, or names we don't know (damaged data): any time.
    expect(
      whyQuiet({ ...base, setup: { direction: "long", sessions: [] }, at: twoUtc, pastR: 3 }),
    ).toBeUndefined();
    const odd = { direction: "long" as const, sessions: ["Mars"] as unknown as ["London"] };
    expect(whyQuiet({ ...base, setup: odd, at: twoUtc, pastR: 3 })).toBeUndefined();
    expect(quietLine("session", { minRR: 2, sessions: ["London"] })).toContain("(London)");
  });

  it("says why in plain words", () => {
    expect(quietLine("reward", { minRR: 2 })).toBe(
      "Held back: last time went less than your 1:2. No alert was shown.",
    );
    expect(quietLine("trend", { minRR: 2, higherLabel: "4h" })).toContain("against the 4h trend");
  });
});

describe("what last time was worth", () => {
  it("in your usual risk, and nothing when it can't say", () => {
    expect(worthLine(3, 100)).toBe(
      "Last time this went 1:3. Risking your usual $100.00, that was about +$300.00.",
    );
    expect(worthLine(undefined, 100)).toBeUndefined();
    expect(worthLine(0, 100)).toBeUndefined();
    expect(worthLine(2, 0)).toBeUndefined();
  });
});

describe("big moves are measured in full", () => {
  it("a run to 12 times the risk reads 1:12", () => {
    const bar = (t: number, c: number) => ({ t, o: c, h: c + 0.1, l: c - 0.1, c });
    // Stop just under 99.9 (risk about 0.15); price then climbs to about 102.
    const bars = [
      bar(0, 100),
      bar(1, 100),
      bar(2, 100),
      ...Array.from({ length: 12 }, (_, i) => bar(3 + i, 100 + (i + 1) * 0.16)),
    ];
    const r = pastReward({ bars, at: 2, direction: "long", source: "chart", interval: "1m" })!;
    expect(r).toBeGreaterThanOrEqual(12);
    expect(worthAlert({}, r, 12)).toBe(true);
  });
});

describe("where the stop goes (your Hunt setting)", () => {
  const bar = (l: number, h: number, c = (l + h) / 2) => ({ t: 0, o: c, h, l, c });
  // Ten candles: the swing low is 90; the last three (the sweep) bottom at 95; each 2 wide.
  const recent = [
    bar(90, 92),
    ...Array.from({ length: 6 }, () => bar(97, 99)),
    bar(95, 97),
    bar(96, 98),
    bar(97, 99, 99),
  ];
  const room = 0.1 * 2; // a tenth of an average candle
  const base = { direction: "long" as const, recent, entry: 99 };

  it("beyond the sweep wick: the low of the sweep candles", () => {
    expect(stopFor({ ...base, trigger: "sweep-low" })).toBeCloseTo(95 - room);
    expect(DEFAULT_STOP.rule).toBe("wick");
  });

  it("beyond your candle when it isn't a sweep", () => {
    expect(stopFor({ ...base, trigger: "shape" })).toBeCloseTo(97 - room);
  });

  it("beyond the last swing low", () => {
    expect(stopFor({ ...base, settings: { ...DEFAULT_STOP, rule: "swing" } })).toBeCloseTo(
      90 - room,
    );
  });

  it("a fixed distance: pips on forex, % on crypto", () => {
    const fixed = { rule: "fixed" as const, pips: 15, pct: 0.5 };
    expect(stopFor({ ...base, entry: 1.1, symbol: "EUR_USD", settings: fixed })).toBeCloseTo(
      1.1 - 0.0015,
      6,
    );
    expect(stopFor({ ...base, entry: 100, symbol: "BTCUSDT", settings: fixed })).toBeCloseTo(99.5);
    expect(
      stopFor({ direction: "short", recent, entry: 100, symbol: "BTCUSDT", settings: fixed }),
    ).toBeCloseTo(100.5);
  });

  it("always on the losing side of the entry", () => {
    expect(stopFor({ ...base, entry: 94, trigger: "sweep-low" })).toBeLessThan(94);
  });
});

describe("the spread counts against you", () => {
  it("a market with a spread reads a little less R than one without", () => {
    const bar = (t: number, c: number) => ({ t, o: c, h: c + 0.001, l: c - 0.001, c });
    const bars = [
      bar(0, 1.1),
      bar(1, 1.1),
      bar(2, 1.1),
      ...Array.from({ length: 12 }, (_, i) => bar(3 + i, 1.1 + (i + 1) * 0.0004)),
    ];
    const plain = pastReward({ bars, at: 2, direction: "long", source: "chart", interval: "1m" })!;
    const eur = pastReward({
      bars,
      at: 2,
      direction: "long",
      source: "chart",
      interval: "1m",
      symbol: "EUR_USD",
    })!;
    expect(eur).toBeLessThan(plain);
  });
});

describe("suggesting a setup to archive", () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 11, 12);
  const setup = { createdAt: now - 60 * DAY };
  const m = (outcome: "win" | "loss", firedAt = now - DAY) =>
    ({ outcome, firedAt }) as unknown as HuntMatch;
  it("when it loses more than it wins, once there are enough results", () => {
    const losing = [m("loss"), m("loss"), m("loss"), m("win"), m("win")];
    expect(losing.length).toBe(STALE_MIN_DECIDED);
    expect(staleReason(setup, losing, now)).toBe("It has lost 3 of its 5 results so far.");
    expect(staleReason(setup, losing.slice(0, 4), now)).toBeUndefined();
  });
  it("when it hasn't brought an alert in a month", () => {
    expect(staleReason(setup, [], now)).toContain(`${STALE_QUIET_DAYS} days`);
    expect(staleReason({ createdAt: now - DAY }, [], now)).toBeUndefined();
  });
  it("never for archived setups or setups you avoid", () => {
    expect(staleReason({ ...setup, archivedAt: now }, [], now)).toBeUndefined();
    expect(staleReason({ ...setup, avoid: true }, [], now)).toBeUndefined();
  });
});
