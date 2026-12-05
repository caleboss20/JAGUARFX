/**
 * "What happened in this trade?", in plain words for a beginner: how you got
 * in, what your plan was, what you changed, how it closed (and why at that
 * price), and the maths behind the result. Pure: built only from the closed
 * trade, so it's the same in the trade panel and the tests.
 */
import { formatMoney, formatQuote, priceDecimals } from "@/lib/format";
import { marketInfo } from "@/features/market/symbols";
import { positionPnl } from "./order-math";
import type { ClosedTrade } from "./paper-engine";

export type ExplainStep = { title: string; text: string };
export type Explanation = {
  headline: string;
  steps: ExplainStep[];
  /** The result, line by line. */
  maths: { label: string; value: string; tone?: "profit" | "loss" }[];
  /** A short lesson to take away, when there is one. */
  lesson?: string;
};

const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + formatMoney(Math.abs(n));
const tone = (n: number) => (n > 0 ? "profit" : n < 0 ? "loss" : undefined);
/** A price gap, shown with the same decimals as the price itself, e.g. 9.00 or 0.00012. */
const gap = (a: number, b: number) => formatQuote(Math.abs(a - b), priceDecimals(a));

export function explainTrade(t: ClosedTrade): Explanation {
  const name = marketInfo(t.symbol)?.displayName ?? t.symbol;
  const buy = t.side === "buy";
  const size = `${+t.size.toPrecision(6)}`;
  const steps: ExplainStep[] = [];

  // 1. Getting in
  steps.push(
    buy
      ? {
          title: `You bought ${name}`,
          text: `You bought ${size} at ${formatQuote(t.entry)}. Buying always happens at the higher of the two prices (the ask). A buy makes money when the price goes up.`,
        }
      : {
          title: `You sold ${name} (a short)`,
          text: `You sold ${size} at ${formatQuote(t.entry)}, without owning it first. That's a short. Selling happens at the lower of the two prices (the bid). A short makes money when the price goes down.`,
        },
  );

  // 2. The plan
  const firstStop = t.initialStopLoss ?? t.stopLoss;
  const riskUsd = Math.abs(positionPnl(t, firstStop));
  steps.push({
    title: "Your plan",
    text:
      `Your stop loss was at ${formatQuote(firstStop)}: if price got there, the trade would close and you'd lose about ${formatMoney(riskUsd)}. That was your risk. ` +
      (t.takeProfit !== undefined
        ? `Your take profit was at ${formatQuote(t.takeProfit)}: if price got there, the trade would close in profit.`
        : "You had no take profit, so the trade could only close at the stop or by hand."),
  });

  // 3. What you changed
  const atBreakeven = t.stopBeforeBreakeven !== undefined && t.stopLoss === t.entry;
  if (atBreakeven)
    steps.push({
      title: "You moved your stop to breakeven",
      text: `When the trade was in profit you pressed Breakeven: your stop moved to your entry, ${formatQuote(t.entry)}. From then on, if price came back, the trade would close at about $0 instead of a loss.`,
    });
  else if (t.stopLoss !== firstStop)
    steps.push({
      title: "You moved your stop",
      text: `You moved your stop from ${formatQuote(firstStop)} to ${formatQuote(t.stopLoss)}.`,
    });

  // 4. How it closed
  const closeSide = buy
    ? "To close a buy you sell, and selling happens at the lower price (the bid)."
    : "To close a short you buy back, and buying happens at the higher price (the ask).";
  if (t.reason === "stop-loss") {
    const slipped = Math.abs(t.exit - t.stopLoss) > 1e-9;
    steps.push({
      title: atBreakeven ? "Price came back to your entry" : "Price reached your stop",
      text:
        `${closeSide} That price reached your stop at ${formatQuote(t.stopLoss)}, so the trade closed. ` +
        (slipped
          ? `It closed at ${formatQuote(t.exit)}, ${gap(t.exit, t.stopLoss)} past your stop. Prices arrive in small jumps: one update was before your stop, the next was already past it, and a stop fills at the first price it gets. This is called slippage. Real brokers have it too.`
          : `It closed exactly at your stop, ${formatQuote(t.exit)}.`),
    });
  } else if (t.reason === "take-profit") {
    steps.push({
      title: "Price reached your target",
      text: `${closeSide} That price reached your take profit at ${formatQuote(t.exit)}, so the trade closed in profit.`,
    });
  } else if (t.reason === "rule-break") {
    steps.push({
      title: "A challenge rule was broken",
      text: `Your equity (open trades included) reached a loss limit of the challenge, so every trade was closed for you at ${formatQuote(t.exit)} and the challenge ended, like at the firm.`,
    });
  } else if (t.reason === "stop-out") {
    steps.push({
      title: "Stop out: the account ran low on margin",
      text: `Your losses got so big that your margin level fell below 50%, so the trade was closed for you at ${formatQuote(t.exit)} to protect the rest of the account. Real brokers do this too. A stop loss closer to your entry, or a smaller size, prevents it.`,
    });
  } else {
    steps.push({
      title: "You closed it yourself",
      text: `${closeSide} You closed the trade by hand at ${formatQuote(t.exit)}.`,
    });
  }

  // 5. The maths
  const gross = positionPnl(t, t.exit);
  const swap = t.swap ?? 0;
  const moved = buy ? t.exit - t.entry : t.entry - t.exit;
  const maths: Explanation["maths"] = [
    {
      label: `Price moved ${moved >= 0 ? "your way" : "against you"}`,
      value: `${formatQuote(t.entry)} to ${formatQuote(t.exit)} (${gap(t.exit, t.entry)})`,
    },
    {
      label: `× your size, ${size}`,
      value: signed(gross),
      tone: tone(gross),
    },
  ];
  if (swap) maths.push({ label: "Overnight swap", value: signed(swap), tone: tone(swap) });
  if (t.fees) maths.push({ label: "Fees", value: signed(-t.fees), tone: "loss" });
  maths.push({ label: "Your result", value: signed(t.pnl), tone: tone(t.pnl) });

  // 6. Headline and lesson
  const small = Math.abs(t.pnl) < Math.max(1, riskUsd * 0.05);
  let headline: string;
  let lesson: string | undefined;
  if (atBreakeven && t.reason === "stop-loss") {
    headline = small
      ? `Breakeven did its job: about $0 (${signed(t.pnl)}) instead of a ${formatMoney(riskUsd)} loss.`
      : `Breakeven closed at ${signed(t.pnl)}.`;
    lesson =
      'Breakeven means "about $0", not exactly $0. Spread and slippage can move it a few cents either way. Some traders move the stop a tiny bit past the entry, into profit, to cover that.';
  } else if (t.reason === "take-profit") headline = `Your plan worked: ${signed(t.pnl)}.`;
  else if (t.reason === "stop-loss")
    headline = `Your stop did its job: it kept the loss to ${signed(t.pnl)}.`;
  else if (t.reason === "rule-break") {
    headline = `The challenge rule closed it: ${signed(t.pnl)}.`;
    lesson = "Size every trade so its stop can't reach the daily loss limit.";
  } else if (t.reason === "stop-out") {
    headline = `The account ran out of room: ${signed(t.pnl)}.`;
    lesson = "Always trade with a stop loss you can afford to hit.";
  } else headline = `You closed it yourself at ${signed(t.pnl)}.`;

  return { headline, steps, maths, lesson };
}
