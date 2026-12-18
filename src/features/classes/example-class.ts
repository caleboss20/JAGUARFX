/**
 * A made-up class, so a mentor can see a full one before anyone joins. The
 * people and trades are invented, and the screen always says so. The faces are
 * stock photos (docs/design-refs/photo-credits.md), one file per first name. The numbers
 * go through the same rules as a real class.
 */
import type { ClassDraft } from "./class-rules";
import { dateIn, momentIn } from "./class-time";
import type { ClassGroup } from "./mentor-dashboard";
import { SESSIONS, type StudentTrade, type TradeRules } from "./trade-rules";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const RULES: TradeRules = {
  maxRiskPct: 1,
  needStop: true,
  minReward: null,
  maxTradesPerDay: 3,
  maxDailyLossPct: null,
  hours: [SESSIONS.london.window],
  countBroken: true,
  timeZone: "Africa/Accra",
};

/** [market, side, risk %, result in R] */
type Row = [string, "buy" | "sell", number, number];
type Person = [string, Row[]];
const LONDON: Person[] = [
  [
    "Ama Serwaa",
    [
      ["EUR_USD", "buy", 1, 1.8],
      ["EUR_USD", "sell", 1, -1],
      ["EUR_USD", "buy", 0.8, 2.1],
      ["EUR_USD", "buy", 1, 0.6],
      ["EUR_USD", "sell", 1, 1.2],
    ],
  ],
  [
    "Kwame Boateng",
    [
      ["EUR_USD", "buy", 1, -1],
      ["EUR_USD", "buy", 3, -1],
      ["EUR_USD", "sell", 4.5, -1],
    ],
  ],
  [
    "Efua Mensah",
    [
      ["EUR_USD", "sell", 0.5, 1.4],
      ["EUR_USD", "buy", 1, 0.9],
    ],
  ],
  ["Yaw Darko", []],
  [
    "Abena Osei",
    [
      ["EUR_USD", "buy", 1, -1],
      ["EUR_USD", "buy", 1, 2.4],
      ["EUR_USD", "sell", 1, 1.1],
      ["EUR_USD", "sell", 0.7, -1],
      ["EUR_USD", "buy", 1, 1.6],
    ],
  ],
  [
    "Kojo Asante",
    [
      ["BTCUSDT", "buy", 1, 2.2],
      ["EUR_USD", "buy", 1, -1],
    ],
  ],
  [
    "Akosua Frimpong",
    [
      ["EUR_USD", "buy", 2.5, 1.3],
      ["EUR_USD", "sell", 1, -1],
    ],
  ],
  ["Nii Lartey", [["EUR_USD", "sell", 1, 0.8]]],
];

/** No pictures: these show their initials, as students without one will. */
const NEW_YORK: Person[] = [
  [
    "Lucas Meyer",
    [
      ["GBP_USD", "buy", 1, 2],
      ["GBP_USD", "sell", 1, -1],
      ["GBP_USD", "buy", 1, 1.5],
    ],
  ],
  [
    "Aiko Tanaka",
    [
      ["GBP_USD", "sell", 1.5, 1.1],
      ["GBP_USD", "buy", 2, -1],
    ],
  ],
  ["Priya Shah", [["GBP_USD", "buy", 0.5, 0.7]]],
];

type Example = {
  id: string;
  people: Person[];
  /** Pictures are in public/class, named after the first name. */
  pictures: boolean;
  /** When they open their two trades a day, on the session's own clock. */
  times: [string, string];
  zone: string;
  draft: Omit<ClassDraft, keyof TradeRules>;
  rules: TradeRules;
  task: { title: string; symbol: string; trades: number };
};

const EXAMPLES: Example[] = [
  {
    id: "example",
    people: LONDON,
    pictures: true,
    times: ["09:00", "11:00"],
    zone: "Europe/London",
    draft: {
      name: "London Session Class",
      mentorName: "Example mentor",
      about: "We trade the London open with a small, fixed risk.",
      language: "en",
      markets: ["EUR_USD", "GBP_USD"],
      startingBalance: 2_500,
      lessons: { days: [0, 2, 4], time: "18:00" },
      approveStudents: true,
      maxStudents: 30,
      inviteDays: 30,
    },
    rules: RULES,
    task: { title: "Five clean trades at the London open", symbol: "EUR_USD", trades: 5 },
  },
  {
    id: "example-new-york",
    people: NEW_YORK,
    pictures: false,
    times: ["09:30", "11:00"],
    zone: "America/New_York",
    draft: {
      name: "New York Class",
      mentorName: "Example mentor",
      about: "One setup on GBP/USD, traded the same way every day.",
      language: "en",
      markets: ["GBP_USD"],
      startingBalance: 10_000,
      lessons: { days: [1, 3], time: "19:00" },
      approveStudents: true,
      maxStudents: 10,
      inviteDays: 30,
    },
    rules: { ...RULES, hours: [SESSIONS.newYork.window], timeZone: "America/New_York" },
    task: { title: "Three trades with one setup", symbol: "GBP_USD", trades: 3 },
  },
];

export const exampleClasses = (now: number): ClassGroup[] => EXAMPLES.map((e) => build(e, now));

/** The last four days forex was open, before today: a made-up trade on a Sunday would look wrong. */
function lastWeekdays(now: number): string[] {
  const days: string[] = [];
  for (let t = now - DAY; days.length < 4; t -= DAY) {
    const weekday = new Date(t).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.unshift(dateIn(t, "UTC"));
  }
  return days;
}

function build(e: Example, now: number): ClassGroup {
  const days = lastWeekdays(now);
  const start = momentIn(days[0], "00:00", "UTC");
  /** Inside the session whatever time it is now; not everyone starts on the first day. */
  const openedAt = (person: number, trade: number) => {
    const slot = trade + (person % 3);
    return momentIn(days[Math.floor(slot / 2)], e.times[slot % 2], e.zone);
  };
  return {
    cls: {
      ...e.draft,
      ...e.rules,
      id: e.id,
      code: "DEMO-2026",
      codeMadeAt: start,
      createdAt: start - 20 * DAY,
      assignments: [
        {
          ...e.task,
          ...e.rules,
          id: `${e.id}-task`,
          createdAt: start,
          dueAt: now + 2 * DAY,
        },
      ],
    },
    students: e.people.map(([name, rows], person) => ({
      id: name,
      name,
      photo: e.pictures ? `/class/${name.split(" ")[0].toLowerCase()}.webp` : undefined,
      trades: rows.map(([symbol, side, riskPct, resultR], i): StudentTrade => ({
        id: `${name}-${i}`,
        symbol,
        side,
        riskPct,
        reward: 2,
        resultPct: riskPct * resultR,
        openedAt: openedAt(person, i),
        closedAt: openedAt(person, i) + HOUR,
      })),
    })),
  };
}
