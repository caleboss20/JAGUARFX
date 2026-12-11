import { expect, it, vi } from "vitest";
import type { VelaBar } from "./bars";
import { freshOrSaved, readSaved, writeSaved } from "./saved-candles";

const MIN = 60_000;
const bar = (i: number): VelaBar => ({
  time: 1_700_000_040_000 + i * MIN,
  open: 1,
  high: 2,
  low: 1,
  close: 2,
  volume: 3,
});
const bars = (n: number) => Array.from({ length: n }, (_, i) => bar(i));
const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};
const tick = () => new Promise((r) => setTimeout(r, 5));

it("keeps the newest 500 candles of the last 8 charts", () => {
  const store = memory();
  for (let i = 0; i < 9; i++) writeSaved(`M${i}|1m`, bars(600), store);
  expect(readSaved("M0|1m", store)).toBeNull();
  expect(readSaved("M8|1m", store)).toEqual(bars(600).slice(-500));
});

it("ignores a damaged save", () => {
  const store = memory();
  store.setItem("jaguar-candle-cache", '{"nope":1}');
  expect(readSaved("X|1m", store)).toBeNull();
});

it("uses fresh candles when they come quickly, and saves them", async () => {
  const store = memory();
  const tell = vi.fn();
  writeSaved("X|1m", bars(2), store);
  const get = freshOrSaved(tell, store, { slow: 50 });
  expect(await get("X|1m", async () => bars(5))).toHaveLength(5);
  expect(tell).not.toHaveBeenCalled();
  expect(readSaved("X|1m", store)).toHaveLength(5);
});

it("shows saved candles while waiting, then hands over the fresh ones once", async () => {
  const store = memory();
  const told: string[] = [];
  writeSaved("X|1m", bars(2), store);
  let answer = (_: VelaBar[]) => {};
  const slow = vi.fn(() => new Promise<VelaBar[]>((r) => (answer = r)));
  const get = freshOrSaved((_, s) => told.push(s), store, { slow: 1 });
  expect(await get("X|1m", slow)).toHaveLength(2);
  answer(bars(5));
  await tick();
  expect(told).toEqual(["catching-up", "arrived"]);
  expect(await get("X|1m", slow)).toHaveLength(5);
  expect(slow).toHaveBeenCalledTimes(1);
});

it("says the saved candles are old when the source fails; with none saved, it fails", async () => {
  const store = memory();
  const told: string[] = [];
  const get = freshOrSaved((_, s) => told.push(s), store, { slow: 1 });
  const broken = () => Promise.reject(new Error("offline"));
  await expect(get("X|1m", broken)).rejects.toThrow("offline");
  writeSaved("X|1m", bars(2), store);
  expect(await get("X|1m", broken)).toHaveLength(2);
  await tick();
  expect(told).toEqual(["catching-up", "stale"]);
});
