/**
 * Live price store: ONE shared connection per data source for every live price on the page.
 *
 *   Crypto: Binance's public WebSocket (no key needed), straight from the browser.
 *   Forex:  OUR server's /api/forex/stream (Server-Sent Events), which relays
 *           OANDA's price stream (OANDA needs a secret token, so the browser
 *           never talks to OANDA directly; see src/features/market/oanda.ts).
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

/** Our own forex price relay (src/app/api/forex/stream/route.ts). */
const FOREX_STREAM_URL = "/api/forex/stream";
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
  /** Money traded in the last 24 hours, in USD (crypto only). */
  volume24h?: number;
};

/**
 * Two Binance streams share the socket:
 *   miniTicker: once a second, the 24h open (for the % change) and the sparkline point;
 *   trade:      every trade, so prices, Open P&L and the candles move in real time.
 */
type StreamMessage = {
  data:
    | { e: "24hrMiniTicker"; E: number; s: string; c: string; o: string; q: string }
    | { e: "trade"; s: string; p: string; T: number };
};

const ticks = new Map<string, LiveTick>();
const listeners = new Set<() => void>();
let socket: WebSocket | null = null;
let forex: EventSource | null = null;
/** Latest forex bid / ask per instrument (OANDA's real prices). */
const books = new Map<string, { bid: number; ask: number }>();
/** Why forex prices are missing (e.g. OANDA not set up), or null. */
let forexProblem: string | null = null;
const historyAt = new Map<string, number>();
/** 24h open per symbol (from miniTicker), so every trade can update the % change. */
const opens = new Map<string, number>();
/** 24h traded value per symbol, in USD (miniTicker's quote volume). */
const volumes = new Map<string, number>();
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
    volume24h: volumes.get(symbol),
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
      volumes.set(data.s, Number(data.q));
      // Keep the newer trade price if trades are ahead of this once-a-second summary.
      const newer = (tradeTimes.get(data.s) ?? 0) > data.E;
      setTick(data.s, newer ? ticks.get(data.s)!.price : Number(data.c), true);
    }
    scheduleNotify();
  };
}

/**
 * Forex: listen to our server's relay of OANDA prices.
 *   "open" event   today's opening price per pair (for the % change)
 *   message        {"s":"EUR_USD","b":bid,"a":ask,"t":ms}, up to 4 a second per pair
 *   "problem"      forex isn't connected on the server: remember why and stop
 */
function connectForex() {
  forex = new EventSource(FOREX_STREAM_URL);
  forex.addEventListener("open", (e) => {
    const data = (e as MessageEvent).data;
    if (!data) return; // the connection's own "open" event has no data
    for (const [s, o] of Object.entries(JSON.parse(data) as Record<string, number>))
      opens.set(s, o);
  });
  forex.addEventListener("problem", (e) => {
    forexProblem = JSON.parse((e as MessageEvent).data) as string;
    forex?.close();
    notify();
  });
  forex.onmessage = (e) => {
    const { s, b, a, t } = JSON.parse(e.data) as { s: string; b: number; a: number; t: number };
    forexProblem = null;
    books.set(s, { bid: b, ask: a });
    // The sparkline gets at most one point a second, like crypto's miniTicker.
    const push = t - (historyAt.get(s) ?? 0) >= 1000;
    if (push) historyAt.set(s, t);
    setTick(s, (b + a) / 2, push);
    scheduleNotify();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!socket) connect();
  if (!forex && typeof EventSource !== "undefined") connectForex();

  return () => {
    listeners.delete(listener);
    // Last subscriber gone (e.g. user navigated away): close the connections.
    if (listeners.size === 0) {
      socket?.close();
      socket = null;
      forex?.close();
      forex = null;
    }
  };
}

/** Live forex bid / ask (undefined until the first price, or for crypto). */
export function useForexBook(symbol: string) {
  return useSyncExternalStore(
    subscribe,
    () => books.get(symbol),
    () => undefined,
  );
}

/** Why forex prices aren't flowing (shown on the Trade screen), or null. */
export function useForexProblem() {
  return useSyncExternalStore(
    subscribe,
    () => forexProblem,
    () => null,
  );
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
