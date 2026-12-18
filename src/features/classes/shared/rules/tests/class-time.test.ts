import { describe, expect, it } from "vitest";
import {
  clockIn,
  allTimeZones,
  cityOf,
  dateIn,
  endOfDay,
  isClockTime,
  isTimeZone,
  lessonText,
  momentIn,
  nextLesson,
  soonestLesson,
} from "../class-time";

const at = (iso: string) => Date.parse(iso);

describe("moments by the class's clock", () => {
  it("reads the same date and time differently in each zone", () => {
    expect(momentIn("2026-12-18", "18:00", "Africa/Accra")).toBe(at("2026-12-18T18:00Z"));
    expect(momentIn("2026-12-18", "18:00", "America/New_York")).toBe(at("2026-12-18T23:00Z"));
    expect(momentIn("2026-12-18", "18:00", "Asia/Kolkata")).toBe(at("2026-12-18T12:30Z"));
  });
  it("follows clock changes, on both sides of them", () => {
    // London springs forward at 01:00 UTC on 28 March 2027.
    expect(momentIn("2027-03-27", "18:00", "Europe/London")).toBe(at("2027-03-27T18:00Z"));
    expect(momentIn("2027-03-28", "18:00", "Europe/London")).toBe(at("2027-03-28T17:00Z"));
    // New York springs forward at 02:00 on 14 March 2027.
    expect(momentIn("2027-03-14", "01:30", "America/New_York")).toBe(at("2027-03-14T06:30Z"));
    expect(momentIn("2027-03-14", "03:30", "America/New_York")).toBe(at("2027-03-14T07:30Z"));
  });
  it("ends a day at the class's midnight, and refuses a date it can't read", () => {
    expect(endOfDay("2026-12-25", "Asia/Tokyo")).toBe(at("2026-12-25T14:59:59Z"));
    expect(endOfDay("", "Asia/Tokyo")).toBeNaN();
  });
  it("names the date each zone is on", () => {
    expect(dateIn(at("2026-12-18T23:30Z"), "Asia/Tokyo")).toBe("2026-12-19");
    expect(dateIn(at("2026-12-18T23:30Z"), "America/Los_Angeles")).toBe("2026-12-18");
  });
});

describe("the next lesson", () => {
  const friday18 = { days: [4], time: "18:00" };
  it("is today before it starts, and next week after", () => {
    expect(nextLesson(friday18, "Africa/Accra", at("2026-12-18T10:00Z"))).toBe(
      at("2026-12-18T18:00Z"),
    );
    expect(nextLesson(friday18, "Africa/Accra", at("2026-12-18T18:05Z"))).toBe(
      at("2026-12-25T18:00Z"),
    );
  });
  it("uses the class's weekday, not the viewer's", () => {
    // Already Saturday in Tokyo while it is Friday in UTC.
    expect(nextLesson(friday18, "Asia/Tokyo", at("2026-12-18T16:00Z"))).toBe(
      at("2026-12-25T09:00Z"),
    );
  });
  it("is nothing without days or with a damaged time", () => {
    expect(nextLesson({ days: [], time: "18:00" }, "UTC", 0)).toBeNull();
    expect(nextLesson({ days: [1], time: "25:00" }, "UTC", 0)).toBeNull();
  });
});

it("says lessons in plain words", () => {
  expect(lessonText({ days: [4, 0, 2], time: "18:00" }, "Africa/Accra")).toBe(
    "Mon, Wed and Fri at 18:00, Accra time",
  );
  expect(lessonText({ days: [0, 1, 2, 3, 4, 5, 6], time: "07:30" }, "UTC")).toBe(
    "Every day at 07:30, UTC time",
  );
  expect(lessonText({ days: [], time: "18:00" }, "UTC")).toBe("");
});

it("knows real zones and clock times from made-up ones", () => {
  expect(["Africa/Accra", "UTC"].every(isTimeZone)).toBe(true);
  expect(["Mars/Base", "", 5, null].some(isTimeZone)).toBe(false);
  expect(isClockTime("09:05")).toBe(true);
  expect(["9:05", "24:00", "", null].some(isClockTime)).toBe(false);
  expect(allTimeZones("Asia/Calcutta")).toContain("Asia/Calcutta");
  expect(cityOf("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
});

it("puts the class teaching next first, and those without lessons last", () => {
  const now = Date.parse("2026-12-18T12:00Z"); // a Friday
  const cls = (name: string, days: number[], timeZone = "UTC") => ({
    name,
    timeZone,
    lessons: { days, time: "18:00" },
  });
  const classes = [
    cls("none", []),
    cls("London", [5]),
    cls("Monday", [1]),
    cls("Dubai", [5], "Asia/Dubai"),
  ];
  expect(soonestLesson(classes, now).map((c) => c.name)).toEqual([
    "Dubai",
    "London",
    "Monday",
    "none",
  ]);
});

it("changes the clock at the exact minute, in the zones where it changes", () => {
  // London springs forward at 01:00 UTC, New York falls back at 06:00 UTC, Lord Howe by half an hour.
  expect(clockIn(Date.parse("2026-03-29T00:59:59Z"), "Europe/London")).toBe("00:59");
  expect(clockIn(Date.parse("2026-03-29T01:00:00Z"), "Europe/London")).toBe("02:00");
  expect(clockIn(Date.parse("2026-11-01T05:59:59Z"), "America/New_York")).toBe("01:59");
  expect(clockIn(Date.parse("2026-11-01T06:00:00Z"), "America/New_York")).toBe("01:00");
  expect(clockIn(Date.parse("2026-10-03T15:29:59Z"), "Australia/Lord_Howe")).toBe("01:59");
  expect(clockIn(Date.parse("2026-10-03T15:30:00Z"), "Australia/Lord_Howe")).toBe("02:30");
  expect(clockIn(Date.parse("2026-12-18T12:07:00Z"), "Asia/Kathmandu")).toBe("17:52");
});
