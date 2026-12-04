/**
 * Trade page (/trade): live chart, order panel and positions in one workspace.
 *
 * Built in pieces (see the Trade page plan): this is piece 1, the layout,
 * live chart and order panel outline. Desktop-first: phones and tablets see a
 * "open Jaguar on your laptop" screen (<TradeScreen /> picks which).
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { TradeScreen } from "@/features/trade/components/trade-screen";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Trade" };

export default function TradePage() {
  // The market comes from the link (?symbol=...), only known at request time.
  return (
    <Suspense fallback={null}>
      <AccountScope kind="practice">
        <TradeScreen />
      </AccountScope>
    </Suspense>
  );
}
