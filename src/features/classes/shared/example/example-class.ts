/**
 * Two made-up classes, so a mentor can see full ones before anyone joins. The
 * people and trades are invented, and shown only after "See an example". The
 * faces are stock photos (docs/design-refs/photo-credits.md), one file per first
 * name. The numbers go through the same rules as a real class.
 */
import type { ClassDraft } from "../rules/class-rules";
import { dateIn, momentIn } from "../rules/class-time";
import { exampleAnswers, exampleChartTask } from "./example-chart";
import { PAST_WEEKS, pastAssignments, pastTrades, type Story } from "./example-history";
import type { Invite } from "../server/invites";
import { SUGGESTED_LEVELS, type Level } from "../rules/levels";
import type { ClassGroup } from "../results/mentor-dashboard";
import {
  ORDER_TYPES,
  ownBreaks,
  SESSIONS,
  type OpenTrade,
  type StudentTrade,
  type TradeRules,
} from "../rules/trade-rules";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The rules of the London class. They are an example, never a suggestion to a mentor. */
const RULES: TradeRules = {
  maxRiskPct: 1,
  needStop: true,
  minReward: null,
  orderTypes: null,
  maxTradesPerDay: 3,
  maxDailyLossPct: null,
  hours: [SESSIONS.london.window],
  side: null,
  strict: [],
  countBroken: true,
  timeZone: "Africa/Accra",
};

const NO_TRADE_RULES: TradeRules = {
  ...RULES,
  maxRiskPct: null,
  needStop: false,
  maxTradesPerDay: null,
  hours: null,
};

/** The mentor's path and checklist in the example. */
const LEVELS: Level[] = [
  {
    id: "small",
    name: "Risk small",
    trades: 10,
    goal: "chosen",
    inARow: false,
    task: "",
    rules: { ...NO_TRADE_RULES, maxRiskPct: 1, needStop: true },
  },
  SUGGESTED_LEVELS[1],
  {
    id: "explain",
    name: "Explain it back",
    trades: 0,
    goal: "own",
    inARow: false,
    task: "Explain one of your trades to me on a call",
    rules: null,
  },
];
const QUESTIONS = ["Why this trade, and why now?", "Where is your stop, and why there?"];

/** What they wrote before each trade, in turn. Anyone not here writes like the others. */
const CAREFUL = [
  [
    "Price broke the Asian high and came back to test it.",
    "Under the last low. If price goes there, I was wrong.",
  ],
  [
    "Second test of the same level, and the trend is up.",
    "Just below the level, with room for the spread.",
  ],
  ["London opened strong and the pullback was small.", "Below the pullback low."],
];
/** What students wrote for QUESTIONS, by name, one list for each trade. */
const REPLIES: Record<string, string[][]> = {
  "Kwame Boateng": [
    ["It looked like it was going up.", "About 10 pips."],
    ["I want to win back the last one.", "Same as before."],
    ["It has to turn now.", ""],
  ],
  "Kojo Asante": [
    ["Bitcoin was moving faster.", "Under the last candle."],
    ["It was the open.", "Below the low."],
  ],
};
const repliesOf = (name: string, i: number) => {
  const own = REPLIES[name] ?? CAREFUL;
  return own[i % own.length];
};

/** [market, side, risk %, result in R] */
type Row = [string, "buy" | "sell", number, number];
type Person = [string, Row[]];

/** How the weeks before went; anyone not here was steady. */
const STEADY: Story = { keepsAtFirst: 0.85, keepsNow: 0.85, wins: 0.39, tradesAWeek: 3 };
const STORIES: Record<string, Story> = {
  "Ama Serwaa": { keepsAtFirst: 0.5, keepsNow: 1, wins: 0.46, tradesAWeek: 4 },
  "Abena Osei": { keepsAtFirst: 0.6, keepsNow: 0.95, wins: 0.43, tradesAWeek: 4 },
  "Kwame Boateng": { keepsAtFirst: 0.9, keepsNow: 0.3, wins: 0.28, tradesAWeek: 4 },
  "Yaw Darko": { keepsAtFirst: 0.8, keepsNow: 0.75, wins: 0.35, tradesAWeek: 1 },
  "Lucas Meyer": { keepsAtFirst: 0.65, keepsNow: 1, wins: 0.45, tradesAWeek: 3 },
  "Aiko Tanaka": { keepsAtFirst: 0.85, keepsNow: 0.45, wins: 0.33, tradesAWeek: 3 },
};

/** Each has a picture in public/class, named after the first name. */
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

/** What a made-up class is built from. */
type Example = {
  id: string;
  people: Person[];
  /** When they open their two trades a day, on the session's own clock. */
  times: [string, string];
  zone: string;
  draft: Omit<ClassDraft, keyof TradeRules>;
  rules: TradeRules;
  task: { title: string; symbol: string; trades: number };
  /** The weeks before: fewer trades, so most students finished them. */
  lastWeeks: { title: string; symbol: string; trades: number };
};

const EXAMPLES: Example[] = [
  {
    id: "example",
    people: LONDON,
    times: ["09:00", "11:00"],
    zone: "Europe/London",
    draft: {
      name: "London Session Class",
      mentorName: "Example mentor",
      about: "We trade the London open with a small, fixed risk.",
      strategies: ["London breakout", "Trend pullback"],
      language: "en",
      markets: ["EUR_USD", "GBP_USD"],
      questions: QUESTIONS,
      levels: LEVELS,
      startingBalance: 2_500,
      lessons: { days: [0, 2, 4], time: "18:00" },
      approveStudents: true,
      maxStudents: 30,
      inviteDays: 30,
    },
    rules: RULES,
    task: { title: "Five clean trades at the London open", symbol: "EUR_USD", trades: 5 },
    lastWeeks: { title: "Three trades at the London open", symbol: "EUR_USD", trades: 3 },
  },
  {
    id: "example-new-york",
    people: NEW_YORK,
    times: ["09:30", "11:00"],
    zone: "America/New_York",
    draft: {
      name: "New York Class",
      mentorName: "Example mentor",
      about: "Simple setups on GBP/USD, traded the same way every day.",
      strategies: ["Break and retest", "Trend pullback"],
      language: "en",
      markets: ["GBP_USD"],
      questions: QUESTIONS,
      levels: LEVELS,
      startingBalance: 10_000,
      lessons: { days: [1, 3], time: "19:00" },
      approveStudents: true,
      maxStudents: 10,
      inviteDays: 30,
    },
    rules: {
      ...RULES,
      minReward: 2,
      strict: ["reward"],
      maxTradesPerDay: 2,
      maxDailyLossPct: 3,
      hours: [SESSIONS.newYork.window],
      timeZone: "America/New_York",
    },
    task: { title: "Three trades with one setup", symbol: "GBP_USD", trades: 3 },
    lastWeeks: { title: "Two trades a week, same setup", symbol: "GBP_USD", trades: 2 },
  },
];

/** For the example's invite card: always a fresh one, and it leads nowhere. */
export const exampleInvite = (madeAt: number): Invite => ({
  link: "x7Kq2mVt9RbE4nWc",
  code: "JAGR-2026",
  madeAt,
});

/** Who is in a trade right now: [market, side, risk %]. One keeps the rules and one doesn't. */
const RUNNING: Record<string, [string, "buy" | "sell", number]> = {
  "Abena Osei": ["EUR_USD", "buy", 1],
  "Akosua Frimpong": ["EUR_USD", "sell", 2],
  "Lucas Meyer": ["GBP_USD", "buy", 1],
};

/** How long ago the example's running trades opened. */
const RUNNING_MINUTES = 4;

/** A few minutes ago, or the last time the class's hours were open: nobody trades at 3 in the morning. */
function runningSince(e: Example, days: string[], now: number): number {
  const recent = now - RUNNING_MINUTES * 60_000;
  const trade = { symbol: "", side: "buy", strategy: null, riskPct: null, reward: null } as const;
  const weekday = new Date(recent).getUTCDay();
  const isOpen = !ownBreaks({ ...trade, id: "", openedAt: recent }, e.rules).includes("hours");
  return isOpen && weekday !== 0 && weekday !== 6
    ? recent
    : momentIn(days[days.length - 1], e.times[1], e.zone);
}

/** Both classes, dated around `now`, so the example is always in the middle of a week. */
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

/** The running trade of one made-up student, if they are in one. */
const runningOf = (name: string, e: Example, openedAt: number): OpenTrade[] => {
  const running = RUNNING[name];
  if (!running) return [];
  const [symbol, side, riskPct] = running;
  const [strategy] = e.draft.strategies;
  return [{ id: `${name}-now`, symbol, side, strategy, riskPct, reward: 2, openedAt }];
};

/** Turns the short rows above into a real class and real students. */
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
      createdAt: start - (PAST_WEEKS * 7 + 1) * DAY,
      // One student's call with the mentor went well.
      moves: e.people === LONDON ? [{ studentId: "Ama Serwaa", to: null, at: start }] : [],
      assignments: [
        {
          ...e.task,
          ...e.rules,
          id: `${e.id}-task`,
          questions: e.draft.questions,
          chart: null,
          createdAt: start,
          startsAt: start,
          dueAt: now + 2 * DAY,
        },
        ...(e.people === LONDON ? [exampleChartTask(e.rules, start, now + 2 * DAY)] : []),
        ...pastAssignments(e.lastWeeks, e.rules, start),
      ],
    },
    students: e.people.map(([name, rows], person) => ({
      id: name,
      name,
      answers: e.people === LONDON ? exampleAnswers(name, start + DAY) : [],
      photo: `/class/${name.split(" ")[0].toLowerCase()}.webp`,
      open: runningOf(name, e, runningSince(e, days, now)),
      trades: [
        ...pastTrades(
          STORIES[name] ?? STEADY,
          person + 1,
          e.task.symbol,
          e.draft.strategies,
          days.map((day) => momentIn(day, e.times[0], e.zone)),
        ),
        ...rows.map(([symbol, side, riskPct, resultR], i): StudentTrade => ({
          id: `${name}-${i}`,
          symbol,
          side,
          orderType: ORDER_TYPES[(person + i) % 3],
          strategy: e.draft.strategies[i % 2],
          riskPct,
          reward: 2,
          resultPct: riskPct * resultR,
          openedAt: openedAt(person, i),
          closedAt: openedAt(person, i) + HOUR,
          replies: repliesOf(name, i),
        })),
      ],
    })),
  };
}
