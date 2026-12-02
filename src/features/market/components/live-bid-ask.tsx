"use client";
/**
 * Sell / Buy buttons priced at the LIVE best bid / best ask.
 *
 * Subscribes to Binance's `bookTicker` stream, which pushes the best bid and
 * ask every time they change, so the buttons always match the live chart.
 * Starts from the server-fetched prices (`initialBid` / `initialAsk`).
 *
 * `size` switches between the desktop terminal and phone app styling.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { BINANCE_WS_SINGLE_URL } from "../symbols";

/** Binance bookTicker message (only the fields we use). */
type BookTickerMessage = { b: string; a: string }; // best bid, best ask

const price = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function LiveBidAsk({
  symbol,
  initialBid,
  initialAsk,
  size = "desktop",
}: {
  symbol: string;
  initialBid?: number;
  initialAsk?: number;
  size?: "desktop" | "phone";
}) {
  const [quote, setQuote] = useState({ bid: initialBid, ask: initialAsk });

  useEffect(() => {
    const socket = new WebSocket(`${BINANCE_WS_SINGLE_URL}/${symbol.toLowerCase()}@bookTicker`);
    socket.onmessage = (event) => {
      const { b, a } = JSON.parse(event.data) as BookTickerMessage;
      setQuote({ bid: Number(b), ask: Number(a) });
    };
    return () => socket.close();
  }, [symbol]);

  const phone = size === "phone";
  const box = phone ? "rounded-[0.7em] py-[0.55em]" : "rounded-[0.35em] py-[0.45em]";

  return (
    <div className={cn("grid grid-cols-2", phone ? "gap-[0.5em]" : "gap-[0.4em]")}>
      <span className={cn("bg-loss text-center text-white", box)}>
        <span className={cn("block text-white/80", phone ? "text-[0.75em]" : "text-[0.8em]")}>
          Sell
        </span>
        <span className="tabular font-semibold">{quote.bid ? price(quote.bid) : "--"}</span>
      </span>
      <span className={cn("bg-profit text-center text-[#0a0a0b]", box)}>
        <span className={cn("block opacity-70", phone ? "text-[0.75em]" : "text-[0.8em]")}>
          Buy
        </span>
        <span className="tabular font-semibold">{quote.ask ? price(quote.ask) : "--"}</span>
      </span>
    </div>
  );
}
