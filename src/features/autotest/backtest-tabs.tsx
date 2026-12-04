"use client";
/** Manual (candle by candle) | Automatic (rules over years of data): the two ways to backtest. */
import { Bot, Hand } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function BacktestTabs() {
  const auto = usePathname().startsWith("/backtest/auto");
  const tab = (on: boolean) =>
    cn(
      "flex h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-medium",
      on ? "bg-surface text-foreground" : "text-muted hover:text-foreground",
    );
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <nav className="bg-foreground/[0.05] flex rounded-lg p-1" aria-label="Backtest mode">
        <Link href="/backtest" aria-current={!auto ? "page" : undefined} className={tab(!auto)}>
          <Hand className="size-4" aria-hidden /> Manual
        </Link>
        <Link href="/backtest/auto" aria-current={auto ? "page" : undefined} className={tab(auto)}>
          <Bot className="size-4" aria-hidden /> Automatic
        </Link>
      </nav>
      <p className="text-muted text-[12.5px]">
        {auto
          ? "Describe a strategy with simple rules. Jaguar tests it on years of real candles in seconds."
          : "Replay past charts candle by candle and take the trades yourself."}
      </p>
    </div>
  );
}
