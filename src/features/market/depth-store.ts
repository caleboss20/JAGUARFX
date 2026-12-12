"use client";
/**
 * The live order book for one crypto market (order-book.ts), from Binance's
 * partial-depth stream. One connection per market, opened only while the DOM
 * tab is on screen and closed when it goes, so nobody pays for it unless they
 * look at it. Binance sends a snapshot every 100 ms; the screen is told at
 * most every DEPTH_DRAW_MS, which is as fast as anyone can read sizes.
 *
 * Messages go through readMessage (size limit, never throws) and readDepth
 * (untrusted data checked level by level). A broken message is skipped.
 */
import { useCallback, useSyncExternalStore } from "react";
import { readDepth, type OrderBook } from "./order-book";
import { readMessage } from "./price-guard";
import { BINANCE_WS_SINGLE_URL } from "./symbols";

/** Redraw the ladder at most this often (ms). */
export const DEPTH_DRAW_MS = 250;
/** Wait this long before reopening a dropped connection (ms). */
const REOPEN_MS = 2_000;

const shown = new Map<string, OrderBook>();
const latest = new Map<string, OrderBook>();
const listeners = new Map<string, Set<() => void>>();
const sockets = new Map<string, WebSocket>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function draw(symbol: string) {
  timers.delete(symbol);
  const book = latest.get(symbol);
  if (!book) return;
  shown.set(symbol, book);
  listeners.get(symbol)?.forEach((l) => l());
}

function open(symbol: string) {
  const socket = new WebSocket(`${BINANCE_WS_SINGLE_URL}/${symbol.toLowerCase()}@depth20@100ms`);
  socket.onmessage = (event) => {
    const book = readDepth(readMessage(event.data));
    if (!book) return;
    latest.set(symbol, book);
    if (!timers.has(symbol))
      timers.set(
        symbol,
        setTimeout(() => draw(symbol), DEPTH_DRAW_MS),
      );
  };
  socket.onclose = () => {
    if (sockets.get(symbol) !== socket) return;
    sockets.delete(symbol);
    if (listeners.get(symbol)?.size) setTimeout(() => ensure(symbol), REOPEN_MS);
  };
  sockets.set(symbol, socket);
}

function ensure(symbol: string) {
  if (!sockets.has(symbol) && listeners.get(symbol)?.size) open(symbol);
}

function subscribe(symbol: string, onChange: () => void): () => void {
  const set = listeners.get(symbol) ?? new Set();
  set.add(onChange);
  listeners.set(symbol, set);
  ensure(symbol);
  return () => {
    set.delete(onChange);
    if (set.size) return;
    const socket = sockets.get(symbol);
    sockets.delete(symbol);
    socket?.close();
    clearTimeout(timers.get(symbol));
    timers.delete(symbol);
    shown.delete(symbol); // an old book must never show as if it were live
    latest.delete(symbol);
  };
}

/** The live book for `symbol` (null: no feed for it, or none arrived yet). */
export function useOrderBook(symbol: string | null): OrderBook | undefined {
  const sub = useCallback(
    (onChange: () => void) => (symbol ? subscribe(symbol, onChange) : () => {}),
    [symbol],
  );
  return useSyncExternalStore(
    sub,
    () => (symbol ? shown.get(symbol) : undefined),
    () => undefined,
  );
}
