"use client";
/**
 * Live best bid / best ask for one symbol, from Binance's `bookTicker` stream
 * (pushed every time either side changes). Returns `undefined` until the first
 * message arrives. Browser-only: use it from Client Components.
 *
 * bid = the price you SELL at, ask = the price you BUY at.
 */
import { useEffect, useState } from "react";
import { BINANCE_WS_SINGLE_URL } from "./symbols";

export type BookTicker = { bid: number; ask: number };

export function useBookTicker(symbol: string): BookTicker | undefined {
  // Keyed by symbol so a symbol switch never shows the previous market's prices.
  const [state, setState] = useState<{ symbol: string; quote: BookTicker } | undefined>();

  useEffect(() => {
    const socket = new WebSocket(`${BINANCE_WS_SINGLE_URL}/${symbol.toLowerCase()}@bookTicker`);
    socket.onmessage = (event) => {
      const { b, a } = JSON.parse(event.data) as { b: string; a: string };
      setState({ symbol, quote: { bid: Number(b), ask: Number(a) } });
    };
    return () => socket.close();
  }, [symbol]);

  return state?.symbol === symbol ? state.quote : undefined;
}
