import { describe, expect, it } from "vitest";
import { newYorkTime, pastEvents, usualJobsDay } from "./past-events";

describe("past events", () => {
  it("knows New York summer and winter time", () => {
    expect(new Date(newYorkTime(2024, 6, 31, 14, 0)).toISOString()).toBe(
      "2024-07-31T18:00:00.000Z",
    );
    expect(new Date(newYorkTime(2024, 11, 18, 14, 0)).toISOString()).toBe(
      "2024-12-18T19:00:00.000Z",
    );
  });
  it("finds the usual jobs-report day", () => {
    expect(usualJobsDay(2024, 8)).toEqual({ y: 2024, m: 9, d: 4 }); // Sept 2024 jobs: 4 Oct
    expect(usualJobsDay(2024, 7)).toEqual({ y: 2024, m: 8, d: 6 }); // Aug 2024 jobs: 6 Sep
  });
  it("lists Fed and jobs days in a range, oldest first", () => {
    const list = pastEvents(Date.UTC(2024, 8, 1), Date.UTC(2024, 9, 31));
    expect(list.map((e) => e.id)).toEqual(["nfp-2024-09-06", "fomc-2024-09-18", "nfp-2024-10-04"]);
  });
});
