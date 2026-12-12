import { describe, expect, it, vi } from "vitest";
import { makeSetup, type Bar, type HuntMatch } from "./hunt";
import { huntPrefsFrom, prefBoolean, prefNumber, stopFrom } from "./hunt-prefs";
import {
  alertWords,
  applyOutcomes,
  closedBarsFrom,
  findMatch,
  isSavedMatch,
  KEEP_MATCHES,
  matchSide,
  mergeMatches,
  momentKey,
  parseSavedList,
  scanChart,
  watchable,
  type ScanInput,
} from "./hunt-scan";

const MIN = 60_000;

/** Candles from a list of closes (small wicks). */
function bars(closes: number[], start = 0): Bar[] {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { t: start + i * MIN, o, h: Math.max(o, c) + 0.2, l: Math.min(o, c) - 0.2, c };
  });
}

/** A climb to 110, then a candle that pokes to 115 and closes back at 108. */
function sweepHigh(scale = 1, start = 0): Bar[] {
  const up = Array.from({ length: 30 }, (_, i) => (100 + (i % 10)) * scale);
  const list = bars(up, start);
  const last = list.at(-1)!;
  list.push({ t: last.t + MIN, o: last.c, h: 115 * scale, l: 107 * scale, c: 108 * scale });
  return list;
}

const setup = makeSetup({
  bars: sweepHigh(),
  index: 30,
  symbol: "BTCUSDT",
  interval: "1m",
  source: "chart",
  now: 1,
})!;

const PREFS = huntPrefsFrom(() => null);
let n = 0;
const input = (over: Partial<ScanInput> = {}): ScanInput => ({
  setups: [setup],
  matches: [],
  symbol: "BTCUSDT",
  interval: "1m",
  bars: sweepHigh(2, 9_000_000),
  prefs: { ...PREFS, minRR: 0 },
  higherTrend: async () => undefined,
  now: 10_000_000,
  newId: () => `id${n++}`,
  ...over,
});

describe("scanChart (the same look in the tab and on the server)", () => {
  it("finds the setup played out again, with its levels", async () => {
    const { found } = await scanChart(input());
    expect(found).toHaveLength(1);
    expect(found[0].setupId).toBe(setup.id);
    expect(found[0].entry).toBe(216);
    expect(found[0].stop).toBeGreaterThan(216); // a short: stop above
    expect(found[0].quiet).toBeUndefined();
  });

  it("holds a match back quietly when it goes against the bigger trend", async () => {
    const { found } = await scanChart(
      input({ higherTrend: async () => ({ label: "15m", trend: "up" }) }),
    );
    expect(found[0].quiet).toBe(true);
    expect(found[0].quietWhy).toBe("trend");
  });

  it("only asks for the bigger trend when something matches", async () => {
    const higherTrend = vi.fn(async () => undefined);
    await scanChart(input({ bars: bars(Array(40).fill(100)), higherTrend }));
    expect(higherTrend).not.toHaveBeenCalled();
  });

  it("doesn't watch archived setups", async () => {
    expect((await scanChart(input({ setups: [{ ...setup, archivedAt: 5 }] }))).found).toEqual([]);
  });

  it("ignores setups on another market or timeframe, and empty candles", async () => {
    expect((await scanChart(input({ symbol: "ETHUSDT" }))).found).toEqual([]);
    expect((await scanChart(input({ interval: "5m" }))).found).toEqual([]);
    expect(await scanChart(input({ bars: [] }))).toEqual({ outcomes: [], found: [] });
  });

  it("ends a running shadow trade at its stop, and gives up on one older than the candles", async () => {
    const live = sweepHigh(2, 9_000_000);
    const running: HuntMatch = {
      id: "m1",
      setupId: setup.id,
      symbol: "BTCUSDT",
      interval: "1m",
      time: live[5].t,
      score: 90,
      bars: [],
      firedAt: 1,
      status: "new",
      entry: 200,
      stop: 205, // a short; later candles reach 218+
      target: 190,
    };
    const old = { ...running, id: "m0", time: live[0].t - MIN };
    const { outcomes } = await scanChart(input({ matches: [running, old] }));
    expect(outcomes).toContainEqual({ id: "m1", outcome: "loss", r: -1 });
    expect(outcomes).toContainEqual({ id: "m0", outcome: "none", r: 0 });
    const after = applyOutcomes([running, old], outcomes);
    expect(after[0].outcome).toBe("loss");
    expect(after[1].outcome).toBe("none");
  });
});

describe("mergeMatches", () => {
  it("never keeps the same moment twice, and keeps KEEP_MATCHES", async () => {
    const { found } = await scanChart(input());
    const first = mergeMatches(found, [], [setup]);
    expect(first.fresh).toHaveLength(1);
    const again = mergeMatches(
      (await scanChart(input({ matches: first.matches }))).found,
      first.matches,
      [setup],
    );
    expect(again.fresh).toEqual([]);
    expect(again.matches).toBe(first.matches);
    const many = Array.from({ length: KEEP_MATCHES + 5 }, (_, i) => ({
      ...found[0],
      id: `x${i}`,
      time: i,
    }));
    const other = { ...found[0], id: "new", time: 10 ** 12 };
    expect(mergeMatches([other], many, [setup]).matches).toHaveLength(KEEP_MATCHES);
  });
});

describe("alertWords", () => {
  it("uses your setup's name, kept short and on one line", () => {
    const w = alertWords({ ...setup, name: `Line\none ${"x".repeat(100)}` });
    expect(w.title).toBe("There's prey out there");
    expect(w.body).toContain('"Line one');
    expect(w.body).not.toContain("\n");
    expect(w.body.length).toBeLessThan(200);
  });
  it("warns about a setup you avoid", () => {
    expect(alertWords({ ...setup, avoid: true }).title).toBe("Careful: a setup you avoid");
  });
});

describe("helpers", () => {
  it("closedBarsFrom keeps closed candles with real numbers only", () => {
    const rows = [
      [0, "1", "2", "0.5", "1.5", "9"],
      [MIN, "x", "2", "0.5", "1.5", "9"], // damaged
      [2 * MIN, "1", "2", "0.5", "1.5", "9"], // still open at now
    ];
    expect(closedBarsFrom(rows, MIN, 2 * MIN + 1).map((b) => b.t)).toEqual([0]);
  });
  it("watchable: Binance's own candles, a minute or longer", () => {
    expect(watchable("1m")).toBe(true);
    expect(watchable("15m")).toBe(true);
    expect(watchable("1s")).toBe(false);
    expect(watchable("nonsense")).toBe(false);
  });
  it("findMatch: by id, or by setup and candle when the tab saved its own copy", () => {
    const m = { id: "a", setupId: "s", time: 5 } as HuntMatch;
    expect(findMatch([m], { id: "a" })).toBe(m);
    expect(findMatch([m], { id: "zz", setupId: "s", at: 5 })).toBe(m);
    expect(findMatch([m], { id: "zz", setupId: "s", at: 6 })).toBeUndefined();
    expect(findMatch([m], {})).toBeUndefined();
  });
  it("matchSide reads the way from the levels", () => {
    expect(matchSide({ entry: 10, stop: 9 })).toBe("long");
    expect(matchSide({ entry: 10, stop: 11 })).toBe("short");
    expect(matchSide({ entry: 10 })).toBeUndefined();
  });
  it("parseSavedList: damaged data is empty, never a crash", () => {
    expect(parseSavedList("{", isSavedMatch, 5)).toEqual([]);
    expect(parseSavedList('[1, {"id":"a"}]', isSavedMatch, 5)).toEqual([]);
  });
  it("momentKey is the setup and the candle", () => {
    expect(momentKey({ setupId: "s", time: 7 })).toBe("s|7");
  });
});

describe("hunt-prefs (read the same in the tab and on the server)", () => {
  it("reads numbers and yes/no like useLocalPref, falling back when damaged", () => {
    expect(prefNumber("2.5", 1)).toBe(2.5);
    expect(prefNumber("", 1)).toBe(1);
    expect(prefNumber("abc", 1)).toBe(1);
    expect(prefNumber(null, 1)).toBe(1);
    expect(prefBoolean("true", false)).toBe(true);
    expect(prefBoolean("false", true)).toBe(false);
    expect(prefBoolean(undefined, true)).toBe(true);
  });
  it("an unknown stop rule or a non-positive distance falls back", () => {
    expect(stopFrom("wild", -1, 0)).toEqual({ rule: "wick", pips: 15, pct: 0.3 });
    expect(stopFrom("swing", 20, 0.5)).toEqual({ rule: "swing", pips: 20, pct: 0.5 });
  });
  it("all settings from saved strings", () => {
    const saved: Record<string, string> = {
      "jaguar-hunt-min-rr": "3",
      "jaguar-hunt-trend": "false",
      "jaguar-hunt-stop-rule": "fixed",
    };
    const p = huntPrefsFrom((k) => saved[k]);
    expect(p).toEqual({
      minRR: 3,
      minLikely: 0,
      checkTrend: false,
      stop: { rule: "fixed", pips: 15, pct: 0.3 },
    });
  });
});
