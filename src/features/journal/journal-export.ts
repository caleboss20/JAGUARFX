/**
 * The journal as an export (Excel, CSV, Word, PDF; see src/lib/export):
 * one row per closed trade with its numbers and your review, plus a summary
 * sheet. Pure (tested in journal-export.test.ts); the menu is
 * components/export-menu.tsx.
 *
 * Everything here is the trader's own data, turned into a file in their own
 * browser. Notes and reasons are free text, so the writers escape them and
 * never let them become formulas.
 */
import type { ExportDoc, Table } from "@/lib/export/table";
import { marketInfo } from "@/features/market/symbols";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import type { Review } from "./journal-store";
import { resultR } from "./trade-story";
import { summarize } from "./journal-stats";

/** "2026-12-12 14:05", in the trader's own time zone, the same every time (no locale surprises). */
export function exportTime(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const round = (n: number, dp: number) =>
  Number.isFinite(n) ? Math.round(n * 10 ** dp) / 10 ** dp : null;
const minutes = (ms: number) => Math.max(0, Math.round(ms / 60_000));

export const TRADE_COLUMNS = [
  "Opened",
  "Closed",
  "Market",
  "Side",
  "Size",
  "Entry",
  "Exit",
  "Stop",
  "Target",
  "Result ($)",
  "Result (R)",
  "Fees ($)",
  "Minutes held",
  "How it closed",
  "Followed plan",
  "Setup",
  "Execution",
  "Reasons",
  "Mistakes",
  "Feeling in",
  "Feeling out",
  "Notes",
] as const;

const CLOSE_WORDS: Record<string, string> = {
  "take-profit": "Take profit",
  "stop-loss": "Stop loss",
  "stop-out": "Stop out",
  "rule-break": "Rule broken",
  manual: "By hand",
};

export function tradeRows(trades: ClosedTrade[], reviews: Readonly<Record<string, Review>>): Table {
  return {
    title: "Trades",
    header: [...TRADE_COLUMNS],
    rows: trades.map((t) => {
      const r = reviews[t.id];
      return [
        exportTime(t.openedAt),
        exportTime(t.closedAt),
        marketInfo(t.symbol)?.displayName ?? t.symbol,
        t.side === "buy" ? "Buy" : "Sell",
        t.size,
        t.entry,
        t.exit,
        t.initialStopLoss ?? t.stopLoss ?? null,
        t.initialTakeProfit ?? t.takeProfit ?? null,
        round(t.pnl, 2),
        round(resultR(t), 2),
        round(t.fees, 2),
        minutes(t.closedAt - t.openedAt),
        CLOSE_WORDS[t.reason] ?? t.reason,
        r?.followedPlan === undefined ? "" : r.followedPlan ? "Yes" : "No",
        r?.setup ?? "",
        r?.execution ?? "",
        (r?.reasons ?? []).join(", "),
        (r?.mistakes ?? []).join(", "),
        r?.feelingIn ?? "",
        r?.feelingOut ?? "",
        r?.note ?? "",
      ];
    }),
  };
}

export function summaryTable(trades: ClosedTrade[], startingBalance: number): Table {
  const s = summarize(trades, "$", startingBalance);
  return {
    title: "Summary",
    header: ["Measure", "Value"],
    rows: [
      ["Trades", s.trades],
      ["Wins", s.wins],
      ["Losses", s.losses],
      ["Win rate (%)", round(s.winRate, 1)],
      ["Expectancy (R per trade)", round(s.expectancyR, 2)],
      ["Total result ($)", round(s.total, 2)],
      ["Average win ($)", round(s.avgWin, 2)],
      ["Average loss ($)", round(s.avgLoss, 2)],
      ["Best trade ($)", round(s.best, 2)],
      ["Worst trade ($)", round(s.worst, 2)],
    ],
  };
}

/** The whole export for one account, newest trades first. */
export function journalExport(
  accountName: string,
  trades: ClosedTrade[],
  reviews: Readonly<Record<string, Review>>,
  startingBalance: number,
  now: number,
): ExportDoc {
  const sorted = [...trades].sort((a, b) => b.closedAt - a.closedAt);
  return {
    title: `Jaguar journal: ${accountName}`,
    subtitle: `${sorted.length} trades, exported ${exportTime(now)}. Paper trading: virtual money.`,
    tables: [tradeRows(sorted, reviews), summaryTable(sorted, startingBalance)],
  };
}
