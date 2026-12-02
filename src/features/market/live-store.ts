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

/**
 * Two Binance streams share the socket:
 *   miniTicker: once a second, the 24h open (for the % change) and the sparkline point;
 *   trade:      every trade, so prices, Open P&L and the candles move in real time.
 */
type StreamMessage = {
  data:
    | { e: "24hrMiniTicker"; E: number; s: string; c: string; o: string }
    | { e: "trade"; s: string; p: string; T: number };
};

const ticks = new Map<string, LiveTick>();
const listeners = new Set<() => void>();
let socket: WebSocket | null = null;
/** 24h open per symbol (from miniTicker), so every trade can update the % change. */
const opens = new Map<string, number>();
/** Time of the newest trade seen per symbol: an older ticker price never overwrites it. */
const tradeTimes = new Map<string, number>();
let pending: ReturnType<typeof setTimeout> | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

/** Busy markets send many trades a second: redraw at most every 50 ms. */
function scheduleNotify() {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    notify();
  }, 50);
}

function setTick(symbol: string, price: number, pushHistory: boolean) {
  const previous = ticks.get(symbol);
  const open = opens.get(symbol);
  // Always store a NEW object: useSyncExternalStore compares snapshots by
  // reference, so mutating the old object would not re-render anything.
  ticks.set(symbol, {
    price,
    changePercent24h: open ? ((price - open) / open) * 100 : (previous?.changePercent24h ?? 0),
    direction:
      !previous || price === previous.price ? "flat" : price > previous.price ? "up" : "down",
    history: pushHistory
      ? [...(previous?.history ?? []), price].slice(-HISTORY_LENGTH)
      : (previous?.history ?? [price]),
  });
}

function connect() {
  const streams = TICKER_SYMBOLS.flatMap((s) => {
    const lower = s.symbol.toLowerCase();
    return [`${lower}@miniTicker`, `${lower}@trade`];
  }).join("/");
  socket = new WebSocket(`${BINANCE_WS_URL}?streams=${streams}`);

  socket.onmessage = (event) => {
    const { data } = JSON.parse(event.data) as StreamMessage;
    if (data.e === "trade") {
      if (data.T < (tradeTimes.get(data.s) ?? 0)) return;
      tradeTimes.set(data.s, data.T);
      setTick(data.s, Number(data.p), false);
    } else {
      opens.set(data.s, Number(data.o));
      // Keep the newer trade price if trades are ahead of this once-a-second summary.
      const newer = (tradeTimes.get(data.s) ?? 0) > data.E;
      setTick(data.s, newer ? ticks.get(data.s)!.price : Number(data.c), true);
    }
    scheduleNotify();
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
