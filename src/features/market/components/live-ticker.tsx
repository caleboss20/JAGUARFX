"use client";
/**
 * CLIENT Component: runs in the browser.
 *
 * Why client? It needs a WebSocket and React state (`useState`, `useEffect`),
 * which only exist in the browser.
 *
 * The pattern used here ("server first, then live"):
 *   1. The server renders the ticker with `initialQuotes` (fast, SEO-friendly,
 *      no loading spinner, works even if JavaScript is slow to load).
 *   2. Once in the browser, we open a WebSocket and update prices in real time.
 */
import { useEffect, useState } from "react";
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BINANCE_WS_URL } from "../symbols";
import type { Quote } from "../types";

/** Binance "miniTicker" stream message (only the fields we use). */
type MiniTickerMessage = {
  data: {
    s: string; // symbol
    c: string; // close (latest) price
    o: string; // open price 24h ago
  };
};

export function LiveTicker({ initialQuotes }: { initialQuotes: Quote[] }) {
  const [quotes, setQuotes] = useState(initialQuotes);

  useEffect(() => {
    // Subscribe to all symbols on ONE connection: /stream?streams=btcusdt@miniTicker/ethusdt@miniTicker
    const streams = initialQuotes.map((q) => `${q.symbol.toLowerCase()}@miniTicker`).join("/");
    const socket = new WebSocket(`${BINANCE_WS_URL}?streams=${streams}`);

    socket.onmessage = (event) => {
      const { data } = JSON.parse(event.data) as MiniTickerMessage;
      const price = Number(data.c);
      const open = Number(data.o);

      // Functional update: always based on the latest state, never a stale copy.
      setQuotes((prev) =>
        prev.map((q) =>
          q.symbol === data.s
            ? { ...q, price, changePercent24h: ((price - open) / open) * 100 }
            : q,
        ),
      );
    };

    // Cleanup: close the socket when the component unmounts (e.g. user navigates away).
    // Without this, every navigation would leak an open connection.
    return () => socket.close();
  }, [initialQuotes]);

  return (
    <ul className="flex gap-8 overflow-x-auto px-4 py-3 text-sm whitespace-nowrap">
      {quotes.map((q) => (
        <li key={q.symbol} className="flex items-center gap-3">
          <span className="font-medium">{q.displayName}</span>
          <span className="tabular">{formatPrice(q.price)}</span>
          <span className={cn("tabular", q.changePercent24h >= 0 ? "text-profit" : "text-loss")}>
            {formatPercent(q.changePercent24h)}
          </span>
        </li>
      ))}
    </ul>
  );
}
