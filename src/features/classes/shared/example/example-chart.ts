/**
 * The example's chart assignment: made-up candles with a story (an uptrend, a
 * pullback to the old high, one last shake-out, then the trend goes on) and
 * what eight students did with it. Their results are worked out by the same
 * code as a real answer, not typed in.
 */
import {
  chartRules,
  entryOf,
  type Candle,
  type ChartAnswer,
  type ChartMoment,
} from "../rules/chart-task";
import type { Assignment } from "../rules/class-rules";
import { seeded } from "./example-history";
import type { TradeRules, TradeSide } from "../rules/trade-rules";

const TASK_ID = "example-chart";
/** A Tuesday, so every candle falls on a day forex was open. */
const FIRST_CANDLE = Date.UTC(2026, 10, 3) / 1000;
const CANDLE_SECONDS = 900;
const PIP = 0.0001;

const SHOWN = 120;
const CANDLES = 180;
/** [candle, price]: the story, with small moves added on the way. */
const STORY: [number, number][] = [
  [0, 1.084],
  [34, 1.0874],
  [58, 1.0858],
  [98, 1.0905],
  [119, 1.0882],
  [124, 1.0876],
  [140, 1.0899],
  [150, 1.0894],
  [179, 1.0934],
];

/** The close of candle `i`, before any noise: the story told in the file's first lines. */
function storyPrice(i: number): number {
  const next = Math.max(
    1,
    STORY.findIndex(([at]) => at >= i),
  );
  const [from, start] = STORY[next - 1];
  const [to, end] = STORY[next];
  return start + ((end - start) * (i - from)) / (to - from);
}

/** Candles around the story. The same on every visit, so the eight answers always fit. */
function makeCandles(): Candle[] {
  const random = seeded(11);
  const pips = (most: number) => (random() - 0.5) * 2 * most * PIP;
  const round = (price: number) => Number(price.toFixed(5));
  let drift = 0;
  let open = round(storyPrice(0));
  return Array.from({ length: CANDLES }, (_, i): Candle => {
    drift = drift * 0.7 + pips(2.2);
    const close = round(storyPrice(i) + drift);
    const high = round(Math.max(open, close) + random() * 2.4 * PIP);
    const low = round(Math.min(open, close) - random() * 2.4 * PIP);
    const candle: Candle = [FIRST_CANDLE + i * CANDLE_SECONDS, open, high, low, close];
    open = close;
    return candle;
  });
}

const CHART: ChartMoment = {
  interval: "15m",
  candles: makeCandles(),
  shown: SHOWN,
  hideMarket: true,
};

export const exampleChartTask = (rules: TradeRules, setAt: number, dueAt: number): Assignment => ({
  ...chartRules(rules),
  id: TASK_ID,
  title: "What would you do here?",
  symbol: "EUR_USD",
  trades: 1,
  questions: ["What do you see?", "Where is your stop, and why there?"],
  chart: CHART,
  createdAt: setAt,
  // A minute before the live one, which stays the current assignment.
  startsAt: setAt - 60_000,
  dueAt,
});

/** [side, candles waited, stop in pips, target as times the risk, risk %, what they wrote] */
type Choice = [TradeSide, number, number, number | null, number, [string, string]];
/** What each student did on the chart, by name. */
const CHOICES: Record<string, Choice | { stayedOut: [string, string] }> = {
  "Ama Serwaa": [
    "buy",
    6,
    12,
    2.5,
    1,
    [
      "An uptrend coming back to the old high. I waited for a candle to turn up.",
      "Under the low of the pullback. Below that the idea is wrong.",
    ],
  ],
  "Abena Osei": [
    "buy",
    8,
    14,
    2,
    1,
    ["Higher highs and higher lows, and this is the pullback.", "Below the last swing low."],
  ],
  "Efua Mensah": [
    "buy",
    0,
    16,
    1.5,
    0.5,
    ["The trend is up and price is at support.", "A little under the level, for the spread."],
  ],
  "Nii Lartey": ["buy", 0, 5, 3, 1, ["Buy the dip.", "5 pips, so I can aim for more."]],
  "Akosua Frimpong": [
    "sell",
    1,
    10,
    2,
    1,
    ["It is falling from the top.", "Above the last few candles."],
  ],
  "Kwame Boateng": ["sell", 0, 8, null, 3, ["It will crash.", ""]],
  "Kojo Asante": {
    stayedOut: ["I can't tell if the pullback is over.", "No trade, so no stop."],
  },
};

/** Yaw hasn't answered yet. */
export function exampleAnswers(name: string, answeredAt: number): ChartAnswer[] {
  const choice = CHOICES[name];
  if (!choice) return [];
  const answer = { taskId: TASK_ID, answeredAt };
  if (!Array.isArray(choice)) return [{ ...answer, trade: null, replies: choice.stayedOut }];
  const [side, waited, stopPips, reward, riskPct, replies] = choice;
  const entryAt = SHOWN - 1 + waited;
  const trade = { side, entryAt, stop: 0, target: null as number | null, riskPct };
  const entry = entryOf(CHART, trade);
  const up = side === "buy" ? 1 : -1;
  trade.stop = entry - up * stopPips * PIP;
  if (reward !== null) trade.target = entry + up * stopPips * reward * PIP;
  return [{ ...answer, trade, strategy: side === "buy" ? "Trend pullback" : undefined, replies }];
}
