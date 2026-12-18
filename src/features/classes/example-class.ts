/**
 * A made-up class, so a mentor can see a full one before anyone joins. The
 * people and trades are invented, and the screen always says so. The faces are
 * stock photos (docs/design-refs/photo-credits.md), one file per first name. The numbers
 * go through the same rules as a real class.
 */
import type { MentorClass, Student } from "./class-rules";
import { dateIn, momentIn } from "./class-time";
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
const PEOPLE: [string, Row[]][] = [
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

export function exampleClass(now: number): { cls: MentorClass; students: Student[] } {
  // Midnight, so the trades below open inside the London session whatever time it is now.
  const start = momentIn(dateIn(now - 4 * DAY, "UTC"), "00:00", "UTC");
  /** Two trades a day, at 09:00 and 11:00 in London, starting on the first day. */
  const openedAt = (i: number) =>
    momentIn(
      dateIn(start + Math.floor(i / 2) * DAY, "UTC"),
      i % 2 === 0 ? "09:00" : "11:00",
      "Europe/London",
    );
  return {
    cls: {
      id: "example",
      name: "London Session Class",
      mentorName: "Example mentor",
      about: "We trade the London open with a small, fixed risk.",
      language: "en",
      markets: ["EUR_USD", "GBP_USD"],
      startingBalance: 2_500,
      ...RULES,
      lessons: { days: [0, 2, 4], time: "18:00" },
      approveStudents: true,
      maxStudents: 30,
      inviteDays: 30,
      code: "DEMO-2026",
      codeMadeAt: start,
      createdAt: start - 20 * DAY,
      assignments: [
        {
          id: "example-task",
          title: "Five clean trades at the London open",
          symbol: "EUR_USD",
          trades: 5,
          ...RULES,
          createdAt: start,
          dueAt: now + 2 * DAY,
        },
      ],
    },
    students: PEOPLE.map(([name, rows]) => ({
      id: name,
      name,
      photo: `/class/${name.split(" ")[0].toLowerCase()}.webp`,
      trades: rows.map(([symbol, side, riskPct, resultR], i): StudentTrade => ({
        id: `${name}-${i}`,
        symbol,
        side,
        riskPct,
        reward: 2,
        resultPct: riskPct * resultR,
        openedAt: openedAt(i),
        closedAt: openedAt(i) + HOUR,
      })),
    })),
  };
}
