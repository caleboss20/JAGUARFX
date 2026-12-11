"use client";
/**
 * The browser tab shows the market you're on, its live price and the day's
 * change ("BTC/USD 46,812.40 −1.42% · Jaguar"), like TradingView's, so you
 * can follow the price from another tab. The page's own title comes back
 * when you leave. Renders nothing.
 */
import { useEffect, useRef } from "react";
import { useLiveTick } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import { formatQuote } from "@/lib/format";

export function TabTitle({ symbol }: { symbol: string }) {
  const tick = useLiveTick(symbol);
  const original = useRef<string | null>(null);

  // Remember the page's title once, and put it back on the way out.
  useEffect(() => {
    original.current = document.title;
    return () => {
      if (original.current) document.title = original.current;
    };
  }, []);

  useEffect(() => {
    const name = marketInfo(symbol)?.displayName ?? symbol;
    if (!tick) {
      document.title = `${name} · Jaguar`;
      return;
    }
    const change = tick.changePercent24h;
    const sign = change >= 0 ? "+" : "−";
    document.title = `${name} ${formatQuote(tick.price)} ${sign}${Math.abs(change).toFixed(2)}% · Jaguar`;
  }, [symbol, tick]);

  return null;
}
