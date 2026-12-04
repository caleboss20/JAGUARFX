/**
 * Backtesting (/backtest): replay past charts candle by candle and practise a
 * strategy with practice trades and a scorecard. Separate from the paper
 * account; saved in this browser.
 */
import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { BacktestView } from "@/features/backtest/components/backtest-view";

export const metadata: Metadata = { title: "Backtesting" };

export default function BacktestPage() {
  return (
    <PageBody>
      <PageHeader
        title="Backtesting"
        description="Replay past charts candle by candle and see how your strategy would have done, before you risk anything on it."
      />
      <div className="mt-6">
        <BacktestView />
      </div>
    </PageBody>
  );
}
