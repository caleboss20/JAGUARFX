import { expect, it } from "vitest";
import { stepsFor, timeframesFor } from "./replay-timeframes";

const HOUR = 3_600_000;
const names = (interval: string, ms: number) => stepsFor(interval, ms).map((s) => s.value);

it("picks candles a trade of that length reads well on", () => {
  const { entry, setup, big } = timeframesFor(2 * HOUR);
  expect([entry.api, setup.api, big.api]).toEqual(["5m", "15m", "4h"]);
  expect(timeframesFor(900 * 24 * HOUR).big.api).toBe("1d");
});

it("tries the size asked for, then bigger ones up to a day", () => {
  expect(names("4h", HOUR)).toEqual(["4h", "6h", "12h", "1d"]);
  expect(names("1d", HOUR)).toEqual(["1d"]);
  expect(names("1w", HOUR)).toEqual(["1w"]);
  expect(stepsFor("3M", HOUR)).toMatchObject([{ value: "3M", api: "1M", factor: 3, months: 3 }]);
  expect(names("nonsense", HOUR)).toEqual([]);
});

it("skips candles too small to hold the whole trade", () => {
  expect(names("1s", 5 * 60_000)[0]).toBe("1s");
  expect(names("1s", HOUR)[0]).toBe("1m");
  expect(names("1m", 72 * HOUR)[0]).toBe("15m");
  expect(names("1m", 3000 * 24 * HOUR)).toEqual(["1d"]);
});
