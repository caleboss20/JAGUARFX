"use client";
/**
 * Live best bid / best ask for one symbol. Crypto comes from the shared,
 * throttled Binance feed (book-store.ts: every message kept, the screen
 * redrawn about ten times a second); forex from our server's prices route
 * (live-store.ts). Returns `undefined` until the first price arrives.
 *
 * bid = the price you SELL at, ask = the price you BUY at.
 */
import { useCallback, useSyncExternalStore } from "react";
import { shownBook, subscribeBook } from "./book-store";
import { useForexBook } from "./live-store";
import { isForex } from "./symbols";

export type BookTicker = { bid: number; ask: number };

export function useBookTicker(symbol: string): BookTicker | undefined {
  const forex = isForex(symbol);
  const forexBook = useForexBook(symbol);
  const subscribe = useCallback(
    (onChange: () => void) => (forex ? () => {} : subscribeBook(symbol, onChange)),
    [symbol, forex],
  );
  const crypto = useSyncExternalStore(
    subscribe,
    () => (forex ? undefined : shownBook(symbol)),
    () => undefined,
  );
  return forex ? forexBook : crypto;
}
