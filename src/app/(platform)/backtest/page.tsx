/**
 * Backtesting (/backtest): replay past charts candle by candle and practise a
 * strategy with practice trades and a scorecard. Separate from the paper
 * account; saved in this browser.
 */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { BacktestView } from "@/features/backtest/components/backtest-view";

export const metadata: Metadata = { title: "Backtesting" };

export default function BacktestPage() {
  return (
    <PageBody>
      {/* The title lives in BacktestView, so a backtest can fold it away for more chart. */}
      <BacktestView />
    </PageBody>
  );
}
