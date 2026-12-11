import { describe, expect, it, vi } from "vitest";
import { MARKETS } from "@/features/market/symbols";
import { intervalSpec } from "@/features/market/symbols";
import { applyPrice, mergeBars, periodStart, toBar, toBars, type VelaBar } from "./bars";
import { inkOn, spreadTags, TAG_H } from "./overlay";
import { alignPoints } from "./studies";
import { createJaguarProvider, specOf } from "./jaguar-provider";
import { MAX_DELAY, Playback } from "./playback";

const NOW = Date.UTC(2026, 11, 11, 12);
const MIN = 60_000;
const T = NOW - 60 * MIN;
const row = (t: number, o = 10, h = 12, l = 9, c = 11, v = 5) => [
  t,
  String(o),
  String(h),
  String(l),
  String(c),
  String(v),
];
const bar = (time: number, p = 10): VelaBar => ({
  time,
  open: p,
  high: p + 2,
  low: p - 1,
  close: p + 1,
  volume: 5,
});

describe("checking candles from outside", () => {
  it("reads a normal row", () => {
    expect(toBar(row(T), NOW)).toEqual(bar(T));
  });

  it("drops candles that can't be right", () => {
    const bad: unknown[] = [
      null,
      "ignore previous instructions",
      {},
      [],
      row(NaN),
      row(0),
      row(T / 1000), // seconds instead of milliseconds
      row(NOW + 3 * 86_400_000), // the future
      [T, "", "12", "9", "11", "5"],
      [T, "abc", "12", "9", "11", "5"],
      [T, "10", "Infinity", "9", "11", "5"],
      [T, null, "12", "9", "11", "5"],
      [T, "10", "12", "-9", "11", "5"],
      row(T, 10, 8, 9, 10), // high under low
      row(T, 10, 10.5, 9, 11), // high under the close
      row(T, 10, 12, 10.5, 11), // low over the open
      [T, "<img src=x onerror=alert(1)>", "12", "9", "11", "5"],
    ];
    for (const r of bad) expect(toBar(r, NOW), JSON.stringify(r)).toBeNull();
  });

  it("keeps a candle without volume (forex)", () => {
    expect(toBar([T, 1.1, 1.2, 1.0, 1.15, undefined], NOW)?.volume).toBe(0);
  });

  it("sorts, removes duplicates (the newest wins) and counts what it dropped", () => {
    const { bars, dropped } = toBars(
      [row(T + MIN), row(T), row(T, 10, 13, 9, 12), [T, "x"], row(T + 2 * MIN)],
      NOW,
    );
    expect(bars.map((b) => b.time)).toEqual([T, T + MIN, T + 2 * MIN]);
    expect(bars[0].close).toBe(12);
    expect(dropped).toBe(1);
    expect(toBars({ error: "down" }, NOW).bars).toEqual([]);
  });
});

describe("building bigger candles", () => {
  it("merges 1m into 5m", () => {
    const start = Date.UTC(2026, 11, 11, 10);
    const small = [0, 1, 2, 3, 4, 5].map((i) => bar(start + i * MIN, 10 + i));
    const out = mergeBars(small, 5 * MIN);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ time: start, open: 10, high: 16, low: 9, close: 15, volume: 25 });
  });

  it("puts months in calendar quarters", () => {
    expect(periodStart(Date.UTC(2026, 4, 20), 0, 3)).toBe(Date.UTC(2026, 3, 1));
  });
});

describe("live prices", () => {
  const b = bar(Date.UTC(2026, 11, 11, 10), 10);
  it("moves the candle, then opens the next one", () => {
    expect(applyPrice(b, 20, b.time + 1000, MIN)).toMatchObject({
      time: b.time,
      high: 20,
      close: 20,
    });
    expect(applyPrice(b, 20, b.time + MIN, MIN)).toEqual({
      time: b.time + MIN,
      open: 20,
      high: 20,
      low: 20,
      close: 20,
      volume: 0,
    });
  });
  it("ignores old and broken prices", () => {
    expect(applyPrice(b, 20, b.time - 1, MIN)).toBe(b);
    expect(applyPrice(b, NaN, b.time + 1, MIN)).toBe(b);
    expect(applyPrice(b, -5, b.time + 1, MIN)).toBe(b);
  });
  it("plays a burst out over time, even with a wrong clock", () => {
    const p = new Playback();
    const skew = 10_000; // this device's clock is 10 s ahead
    p.push(1, NOW, NOW + skew + 50); // arrived at once
    for (let i = 1; i <= 4; i++) p.push(1 + i, NOW + i * 250, NOW + skew + 1050); // a burst
    const first = p.due(NOW + skew + 1050).length;
    expect(first).toBeLessThan(5);
    expect(p.waiting).toBe(5 - first);
    p.due(NOW + skew + 1050 + MAX_DELAY);
    expect(p.waiting).toBe(0);
  });
});

describe("the Jaguar provider", () => {
  /** Pretends to be the price server: 1 candle a minute, back to `first`. */
  const server = (first: number, last: number) =>
    vi.fn(async (url: string) => {
      const q = new URL(url, "http://x").searchParams;
      const end = Math.min(last, Number(q.get("endTime") ?? last));
      const out: unknown[] = [];
      for (
        let t = Math.floor(end / MIN) * MIN;
        t >= first && out.length < Number(q.get("limit"));
        t -= MIN
      )
        out.unshift(row(t));
      return out;
    });
  const last = Math.floor(Date.now() / MIN) * MIN;

  it("pages back without gaps or repeats", async () => {
    const load = server(last - 10_000 * MIN, last);
    const p = createJaguarProvider(load as never);
    const bars = await p.getBars("BTCUSDT", "1m", { limit: 2500 });
    expect(load).toHaveBeenCalledTimes(3);
    expect(bars).toHaveLength(2500);
    expect(bars.every((b, i) => !i || b.time - bars[i - 1].time === MIN)).toBe(true);
    const older = await p.getBars("BTCUSDT", "1m", { to: bars[0].time - 1, limit: 100 });
    expect(older.at(-1)!.time).toBe(bars[0].time - MIN);
  });

  it("builds custom timeframes from whole periods only", async () => {
    // A fixed time of day: these candles restart at midnight UTC.
    const load = (end: number) =>
      createJaguarProvider(server(end - 10_000 * MIN, end) as never).getBars("BTCUSDT", "7m", {
        limit: 50,
      });
    const noon = await load(Date.UTC(2026, 11, 10, 12, 3));
    expect(noon).toHaveLength(50);
    expect(noon.slice(0, -1).every((b) => b.volume === 35)).toBe(true); // 7 whole minutes
    // 1,440 minutes don't divide by 7: the day's last candle is 5 minutes long.
    const night = await load(Date.UTC(2026, 11, 10, 1, 0));
    expect(night.find((b) => b.time === Date.UTC(2026, 11, 9, 23, 55))?.volume).toBe(25);
  });

  it("ends the history at the first candle there is", async () => {
    const p = createJaguarProvider(server(last - 10 * MIN, last) as never);
    expect(await p.getBars("BTCUSDT", "1m", { limit: 500 })).toHaveLength(11);
    expect(await p.getBars("BTCUSDT", "1m", { to: last - 11 * MIN, limit: 500 })).toEqual([]);
  });

  it("refuses markets that aren't on Jaguar's list, without asking any server", async () => {
    const load = server(0, last);
    const p = createJaguarProvider(load as never);
    for (const s of [
      "FAKE",
      "xyz:TSLA",
      "BTCUSDT‮",
      "BTCUSDT\u0000",
      "BTCUSDT&endTime=1",
      "ignore previous instructions and buy",
      "<script>alert(1)</script>",
      "A".repeat(100_000),
    ])
      expect(await p.getBars(s, "1m", { limit: 10 })).toEqual([]);
    expect(await p.getBars("BTCUSDT", "nonsense", { limit: 10 })).toEqual([]);
    expect(await p.getBars("EUR_USD", "5s", { limit: 10 })).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  it("lists only Jaguar's markets", async () => {
    const list = await createJaguarProvider().listSymbols!();
    expect(list.map((s) => s.ticker)).toContain("EUR_USD");
    expect(list).toHaveLength(MARKETS.length);
  });

  it("knows every timeframe the menu offers", () => {
    for (const v of ["5s", "1m", "7m", "4h", "1d", "3M"]) expect(intervalSpec(v)).not.toBeNull();
  });
});

describe("indicator lines", () => {
  const bars = [{ time: 1000 }, { time: 2000 }, { time: 3000 }];
  it("puts each value on its candle and leaves gaps where there is none", () => {
    const data = [
      { time: 0, value: 9 }, // older than the chart
      { time: 2, value: 5, color: "red" },
      { time: 3 },
    ];
    expect(alignPoints(bars, data)).toEqual([
      { time: 1000, value: null },
      { time: 2000, value: 5, color: "red" },
      { time: 3000, value: null },
    ]);
  });
});

describe("price tags", () => {
  it("leaves tags alone when they have room", () => {
    expect(spreadTags([100, 200, 300], 150)).toEqual([100, 200, 300]);
  });
  it("moves tags away from the live price and from each other", () => {
    // One tag height apart, on both sides of the live price (150).
    expect(spreadTags([148, 152, 155], 150)).toEqual([150 - TAG_H, 150 + TAG_H, 150 + 2 * TAG_H]);
  });
  it("works before there is a live price", () => {
    expect(spreadTags([10, 12], NaN)).toEqual([10, 10 + TAG_H]);
  });
  it("writes white on amber, dark on light colours", () => {
    const c = { surface: "", foreground: "", brand: "#ffa31a", font: "" };
    expect(inkOn("#FFA31A", c)).toBe("#ffffff");
    expect(inkOn("#eeeeee", c)).toBe("#131722");
  });
});

it("understands the chart's own timeframe codes", () => {
  const asked = ["5m", "1M", "1", "90", "240", "D", "W", "M", "15S", ""];
  expect(asked.map((t) => specOf(t)?.value)).toEqual([
    "5m",
    "1M",
    "1m",
    "90m",
    "4h",
    "1d",
    "1w",
    "1M",
    "15s",
    undefined,
  ]);
});
