/** Automatic backtest (/backtest/auto): test a rule-based strategy on years of real candles. */
import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { AutoBacktest } from "@/features/autotest/auto-backtest";
import { BacktestTabs } from "@/features/autotest/backtest-tabs";

export const metadata: Metadata = { title: "Automatic backtest" };

export default function AutoBacktestPage() {
  return (
    <PageBody>
      <PageHeader
        title="Backtesting"
        description="Replay past charts candle by candle and see how your strategy would have done, before you risk anything on it."
      />
      <BacktestTabs />
      <AutoBacktest />
    </PageBody>
  );
}
