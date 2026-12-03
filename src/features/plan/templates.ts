/**
 * Ready-made plans to start from. Written for beginners: every step is
 * something you can actually do on the chart, in plain words. Copy one into
 * "My plans", then change anything to fit how you trade.
 */
import { DEFAULT_RISK } from "./plan-rules";
import type { Plan } from "./plan-store";

export type Template = Omit<Plan, "id" | "createdAt" | "examples" | "reviewedAt"> & {
  key: string;
  /** Who it suits, shown on the card. */
  level: "Beginner" | "Intermediate";
};

export const TEMPLATES: Template[] = [
  {
    key: "basics",
    level: "Beginner",
    name: "Safe start",
    summary: "The rules every new trader should follow first",
    color: "#16a34a",
    steps: [
      "Open the 4h chart and decide: is price mostly going up, down, or sideways?",
      "Only look for buys when it's going up, sells when it's going down. Skip sideways.",
      "Drop to the 15m chart and wait for price to come back to a level it respected before.",
    ],
    criteria: [
      "I trade WITH the 4h direction",
      "Price is at a clear level (support / resistance)",
      "My stop loss is set before I enter",
      "My target is at least 2x my risk",
    ],
    management: ["Don't touch the stop loss, except to move it to entry after 1R"],
    exits: ["Exit at the target or the stop. No closing early because I'm nervous."],
    notes: "Small, boring and consistent beats big and exciting. Protect the account first.",
    risk: { ...DEFAULT_RISK, riskPerTradePct: 0.5, maxTradesPerDay: 2, dailyLossPct: 2 },
  },
  {
    key: "pullback",
    level: "Beginner",
    name: "Trend pullback",
    summary: "Join a strong trend after a small pause",
    color: "#2962ff",
    steps: [
      "On the 1h chart, find a clear trend: higher highs and higher lows (or lower for sells).",
      "Wait for price to pull back to the last higher low, or the 50% of the last move.",
      "On the 5m chart, wait for a candle that pushes back in the trend's direction.",
    ],
    criteria: [
      "Clear trend on the 1h",
      "Pullback reached my area (old high / low or 50%)",
      "A 5m candle closed back in the trend's direction",
      "Reward : risk is 1 : 2 or more",
    ],
    management: ["Take half off at 2R and move the stop to entry"],
    exits: ["Exit everything if price closes beyond the pullback low (for buys)"],
    notes: "",
    risk: { ...DEFAULT_RISK },
  },
  {
    key: "sweep",
    level: "Intermediate",
    name: "Liquidity sweep",
    summary: "Trade the reversal after stops get taken",
    color: "#9333ea",
    steps: [
      "Mark the previous day's high and low, and any equal highs / lows.",
      "Wait for price to poke past one of them (taking traders' stops) and come back.",
      "On the 5m chart, wait for a break of the last swing in the new direction.",
      "Enter on the pullback into the zone that caused that break.",
    ],
    criteria: [
      "A clear high / low was swept",
      "Price closed back inside the range",
      "Structure broke in the new direction",
      "Entry is in a fresh supply / demand zone",
      "During London or New York",
    ],
    management: ["Stop goes just past the sweep wick. Move to entry after 1R."],
    exits: ["Target the opposite side of the range"],
    notes: "If the sweep keeps going and doesn't come back, there's no trade.",
    risk: { ...DEFAULT_RISK, sessions: ["London", "New York"] },
  },
  {
    key: "breakout",
    level: "Intermediate",
    name: "Session breakout",
    summary: "Trade the London breakout of the Asia range",
    color: "#e11d48",
    steps: [
      "Mark the high and low of the Asia session (00:00 to 07:00 UTC).",
      "When London opens, wait for a 15m candle to close outside that range.",
      "Enter on the retest of the broken high / low.",
    ],
    criteria: [
      "Asia range is tight and clear",
      "A 15m candle closed outside the range",
      "Price came back to retest the broken level",
      "No big news in the next hour",
    ],
    management: ["If price comes back inside the range, close the trade"],
    exits: ["Target 2x the size of the Asia range"],
    notes: "",
    risk: { ...DEFAULT_RISK, sessions: ["London"], maxTradesPerDay: 2 },
  },
];
