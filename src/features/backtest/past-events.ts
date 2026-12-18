/**
 * Big scheduled US events in the past, for the backtest chart: the moments
 * that move every market Jaguar has (all are priced in US dollars).
 *
 *   - Fed rate decisions: the Fed's published meeting calendar, 2pm New York.
 *   - US jobs report (NFP): 8:30am New York on its usual date, the third
 *     Friday after the week that includes the 12th of the month. A few were
 *     moved (holidays, the 2025 shutdown), so these are labelled "usual date".
 *
 * The free calendar feed Jaguar uses only covers the current week, so older
 * events come from these schedules. Pure functions, tested.
 */

export type PastEvent = {
  id: string;
  /** Milliseconds since 1970 (UTC). */
  at: number;
  /** Short label drawn on the chart. */
  label: string;
  title: string;
  explain: string;
};

/** Second day of each Fed meeting (the decision day). */
const FOMC: string[] = [
  "2023-02-01",
  "2023-03-22",
  "2023-05-03",
  "2023-06-14",
  "2023-07-26",
  "2023-09-20",
  "2023-11-01",
  "2023-12-13",
  "2024-01-31",
  "2024-03-20",
  "2024-05-01",
  "2024-06-12",
  "2024-07-31",
  "2024-09-18",
  "2024-11-07",
  "2024-12-18",
  "2025-01-29",
  "2025-03-19",
  "2025-05-07",
  "2025-06-18",
  "2025-07-30",
  "2025-09-17",
  "2025-10-29",
  "2025-12-10",
  "2026-01-28",
  "2026-03-18",
  "2026-04-29",
  "2026-06-17",
  "2026-07-29",
  "2026-09-16",
  "2026-10-28",
  "2026-12-09",
];

/** Jobs reports that did not come out on their usual date. */
const NFP_SKIPPED = new Set(["2025-10-03", "2025-11-07"]);

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** One formatter for every call: making one is slow, and backtests ask for thousands of times. */
const NEW_YORK_HOUR = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  hourCycle: "h23",
});

/** A New York wall-clock time as UTC milliseconds (handles summer time). */
export function newYorkTime(y: number, m: number, d: number, h: number, min: number): number {
  let guess = Date.UTC(y, m, d, h + 5, min); // New York is UTC-5 in winter
  const parts = NEW_YORK_HOUR.formatToParts(new Date(guess));
  const nyHour = Number(parts.find((p) => p.type === "hour")?.value ?? h);
  guess -= (nyHour - h) * 3_600_000;
  return guess;
}

/** The usual jobs-report date for a reference month: 3rd Friday after the week holding the 12th. */
export function usualJobsDay(y: number, m: number): { y: number; m: number; d: number } {
  const twelfth = new Date(Date.UTC(y, m, 12));
  const saturday = 12 + (6 - twelfth.getUTCDay()); // end of the week (Sun-Sat) that holds the 12th
  const firstFriday = saturday + 6;
  const day = new Date(Date.UTC(y, m, firstFriday + 14));
  return { y: day.getUTCFullYear(), m: day.getUTCMonth(), d: day.getUTCDate() };
}

const DAY = 86_400_000;
/** Events already worked out, by UTC day: the spread asks for every candle of a backtest. */
const eventsByDay = new Map<number, PastEvent[]>();

/** Every event between two times (ms), oldest first. */
export function pastEvents(from: number, to: number): PastEvent[] {
  const firstDay = Math.floor(from / DAY);
  const lastDay = Math.floor(to / DAY);
  // A long stretch (the list beside a chart) is worked out in one go.
  if (lastDay - firstDay > 2) return workOutEvents(from, to);
  const out: PastEvent[] = [];
  for (let day = firstDay; day <= lastDay; day++) {
    let events = eventsByDay.get(day);
    if (!events) {
      events = workOutEvents(day * DAY, (day + 1) * DAY - 1);
      eventsByDay.set(day, events);
    }
    for (const e of events) if (e.at >= from && e.at <= to) out.push(e);
  }
  return out;
}

function workOutEvents(from: number, to: number): PastEvent[] {
  const out: PastEvent[] = [];
  for (const day of FOMC) {
    const [y, m, d] = day.split("-").map(Number);
    const at = newYorkTime(y, m - 1, d, 14, 0);
    if (at >= from && at <= to)
      out.push({
        id: `fomc-${day}`,
        at,
        label: "Fed",
        title: "Fed interest rate decision",
        explain:
          "The US central bank sets interest rates. Prices often jump in both directions in the minutes after.",
      });
  }
  const start = new Date(from);
  for (let y = start.getUTCFullYear() - 1, m = start.getUTCMonth(); ; m++) {
    if (m > 11) {
      m = 0;
      y++;
    }
    const r = usualJobsDay(y, m);
    const at = newYorkTime(r.y, r.m, r.d, 8, 30);
    if (at > to) break;
    if (at >= from && !NFP_SKIPPED.has(iso(r.y, r.m, r.d)))
      out.push({
        id: `nfp-${iso(r.y, r.m, r.d)}`,
        at,
        label: "Jobs",
        title: "US jobs report (usual date)",
        explain:
          "How many jobs the US added last month. One of the biggest movers for the dollar, gold and crypto.",
      });
  }
  return out.sort((a, b) => a.at - b.at);
}
