/**
 * Live price store: ONE shared WebSocket for every live price on the page.
 *
 * Why a store? Several components show live prices (the ticker strip, the
 * floating price cards...). If each opened its own WebSocket we'd waste
 * connections and they could disagree for a moment. Instead:
 *
 *   Binance WebSocket ──▶ this store ──▶ useLiveTick("BTCUSDT") in any component
 *
 * It's a tiny "external store" read with React's useSyncExternalStore, the
 * official hook for subscribing to data that lives outside React.
 * The socket opens when the first component subscribes and closes when the
 * last one unmounts.
 *
 * Browser-only: only call these from Client Components.
 */
import { useSyncExternalStore } from "react";
import { BINANCE_WS_URL, TICKER_SYMBOLS } from "./symbols";
import type { Quote } from "./types";

/** How many recent prices to keep per symbol (for sparklines). */
const HISTORY_LENGTH = 60;

export type LiveTick = {
  price: number;
  changePercent24h: number;
  /** Did the last update go up or down? Drives the green/red flash. */
  direction: "up" | "down" | "flat";
  /** Recent prices, oldest first. */
  history: number[];
};

/** Binance "miniTicker" stream message (only the fields we use). */
type MiniTickerMessage = {
  data: { s: string; c: string; o: string }; // symbol, close (latest), open 24h ago
};

const ticks = new Map<string, LiveTick>();
const listeners = new Set<() => void>();
let socket: WebSocket | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

function connect() {
  const streams = TICKER_SYMBOLS.map((s) => `${s.symbol.toLowerCase()}@miniTicker`).join("/");
  socket = new WebSocket(`${BINANCE_WS_URL}?streams=${streams}`);

  socket.onmessage = (event) => {
    const { data } = JSON.parse(event.data) as MiniTickerMessage;
    const price = Number(data.c);
    const open = Number(data.o);
    const previous = ticks.get(data.s);

    // Always store a NEW object: useSyncExternalStore compares snapshots by
    // reference, so mutating the old object would not re-render anything.
    ticks.set(data.s, {
      price,
      changePercent24h: ((price - open) / open) * 100,
      direction:
        !previous || price === previous.price ? "flat" : price > previous.price ? "up" : "down",
      history: [...(previous?.history ?? []), price].slice(-HISTORY_LENGTH),
    });
    notify();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!socket) connect();

  return () => {
    listeners.delete(listener);
    // Last subscriber gone (e.g. user navigated away): close the connection.
    if (listeners.size === 0 && socket) {
      socket.close();
      socket = null;
    }
  };
}

/**
 * Seed the store with server-rendered quotes so components show real
 * numbers immediately, before the first WebSocket message arrives.
 * Never overwrites live data that's already there.
 */
export function seedQuotes(quotes: Quote[]) {
  let changed = false;
  for (const q of quotes) {
    if (!ticks.has(q.symbol)) {
      ticks.set(q.symbol, {
        price: q.price,
        changePercent24h: q.changePercent24h,
        direction: "flat",
        history: [q.price],
      });
      changed = true;
    }
  }
  if (changed) notify();
}

/**
 * Live data for one symbol. Re-renders the component only when THAT
 * symbol's tick changes. Returns `undefined` until data exists.
 */
export function useLiveTick(symbol: string): LiveTick | undefined {
  return useSyncExternalStore(
    subscribe,
    () => ticks.get(symbol), // browser snapshot
    () => undefined, // server snapshot: no live data during server rendering
  );
}

/**
 * Non-React access for background logic (e.g. the paper-trading engine
 * checking stops and targets on every tick). `onLiveTicks` keeps the socket
 * open like any other subscriber; call the returned function to stop.
 */
export const onLiveTicks = subscribe;
export const getLiveTick = (symbol: string): LiveTick | undefined => ticks.get(symbol);
