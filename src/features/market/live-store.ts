/**
 * Live price store: ONE shared connection per data source for every live price on the page.
 *
 *   Crypto: Binance's public WebSocket (no key needed), straight from the browser.
 *   Forex:  Kraken's public WebSocket for EUR/USD, GBP/USD, AUD/USD and USD/CAD, and gold
 *           (Binance's PAXG) on the Binance socket: both live, like crypto.
 *           OUR server's /api/forex/prices, asked every few seconds, fills in
 *           today's opening prices and any feed that's down
 *           (see src/features/market/forex-feed.ts).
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
import { BINANCE_WS_URL, FOREX_SYMBOLS, TICKER_SYMBOLS } from "./symbols";

/** Kraken's public WebSocket and the pairs it prices live (its name -> ours). */
const KRAKEN_WS_URL = "wss://ws.kraken.com/v2";
const KRAKEN_LIVE: Record<string, string> = {
  "EUR/USD": "EUR_USD",
  "GBP/USD": "GBP_USD",
  "AUD/USD": "AUD_USD",
  "USD/CAD": "USD_CAD",
};
/** Gold: Binance's PAXG token (backed 1:1 by real gold) stands in for XAU/USD. */
const GOLD_STREAM = "PAXGUSDT";

/** Our own forex prices route (src/app/api/forex/prices/route.ts), and how often we ask it. */
const FOREX_PRICES_URL = "/api/forex/prices";
const FOREX_POLL_MS = 3000;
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
let forex: ReturnType<typeof setTimeout> | null = null;
let krakenSocket: WebSocket | null = null;
/** When each forex market last got a live (WebSocket) price: polling leaves those alone. */
const liveAt = new Map<string, number>();
/** Latest forex bid / ask per instrument. */
const books = new Map<string, { bid: number; ask: number }>();
/** Why forex prices are missing (a friendly message), or null. */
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

/**
 * A live forex price: bid / ask are the price ± half the pair's usual spread
 * (like a Standard broker account), rounded to a tenth of a pip.
 */
function setForexPrice(symbol: string, mid: number, at: number) {
  const info = FOREX_SYMBOLS.find((m) => m.symbol === symbol);
  if (!info || !Number.isFinite(mid)) return;
  const digits = Math.round(-Math.log10(info.pip)) + 1;
  const half = (info.spreadPips * info.pip) / 2;
  const fix = (v: number) => Number(v.toFixed(digits));
  books.set(symbol, { bid: fix(mid - half), ask: fix(mid + half) });
  liveAt.set(symbol, Date.now());
  forexProblem = null;
  const push = at - (historyAt.get(symbol) ?? 0) >= 1000;
  if (push) historyAt.set(symbol, at);
  setTick(symbol, fix(mid), push);
  scheduleNotify();
}

/** Kraken: a ticker message every time the best bid or ask moves. Reconnects if dropped. */
function connectKraken() {
  const ws = new WebSocket(KRAKEN_WS_URL);
  krakenSocket = ws;
  ws.onopen = () =>
    ws.send(
      JSON.stringify({
        method: "subscribe",
        params: { channel: "ticker", symbol: Object.keys(KRAKEN_LIVE), event_trigger: "bbo" },
      }),
    );
  ws.onmessage = (event) => {
    const m = JSON.parse(event.data) as {
      channel?: string;
      data?: { symbol: string; bid: number; ask: number }[];
    };
    if (m.channel !== "ticker" || !m.data) return;
    for (const t of m.data) {
      const symbol = KRAKEN_LIVE[t.symbol];
      if (symbol) setForexPrice(symbol, (t.bid + t.ask) / 2, Date.now());
    }
  };
  ws.onclose = () => {
    if (krakenSocket !== ws) return; // closed on purpose
    krakenSocket = null;
    setTimeout(() => {
      if (listeners.size > 0 && !krakenSocket) connectKraken();
    }, 3000);
  };
}

function connect() {
  const streams = [
    ...TICKER_SYMBOLS.flatMap((s) => {
      const lower = s.symbol.toLowerCase();
      return [`${lower}@miniTicker`, `${lower}@trade`];
    }),
    `${GOLD_STREAM.toLowerCase()}@trade`,
  ].join("/");
  socket = new WebSocket(`${BINANCE_WS_URL}?streams=${streams}`);

  socket.onmessage = (event) => {
    const { data } = JSON.parse(event.data) as StreamMessage;
    if (data.s === GOLD_STREAM) {
      if (data.e === "trade") setForexPrice("XAU_USD", Number(data.p), data.T);
      return;
    }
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
 * Forex: ask our server for the latest prices every few seconds (Yahoo has no
 * live stream). The answer: {"prices":[{"s":"EUR_USD","b":bid,"a":ask,"t":ms}],
 * "opens":{...today's opening prices}}, or {"error": friendly message}.
 * Polling pauses while the tab is hidden.
 */
let forexFailures = 0;
/** Bumped when polling stops, so an answer still on its way is ignored. */
let forexRun = 0;
async function pollForex(run: number) {
  if (run !== forexRun) return;
  if (typeof document === "undefined" || !document.hidden) {
    try {
      const res = await fetch(FOREX_PRICES_URL, { cache: "no-store" });
      const data = (await res.json()) as {
        prices?: { s: string; b: number; a: number; t: number }[];
        opens?: Record<string, number>;
        error?: string;
      };
      if (run !== forexRun) return;
      if (!res.ok || !data.prices) throw new Error(data.error ?? "No forex prices");
      forexFailures = 0;
      forexProblem = null;
      for (const [s, o] of Object.entries(data.opens ?? {})) opens.set(s, o);
      for (const { s, b, a, t } of data.prices) {
        // A live feed is already pricing this market: keep its fresher prices.
        if (Date.now() - (liveAt.get(s) ?? 0) < 15_000) continue;
        const before = books.get(s);
        if (before?.bid === b && before.ask === a) continue; // nothing new for this pair
        books.set(s, { bid: b, ask: a });
        const push = t - (historyAt.get(s) ?? 0) >= 1000;
        if (push) historyAt.set(s, t);
        setTick(s, (b + a) / 2, push);
      }
      scheduleNotify();
    } catch (error) {
      if (run !== forexRun) return;
      // One slow answer isn't worth a warning; a few in a row are.
      if (++forexFailures >= 3) {
        forexProblem =
          error instanceof Error && error.message.startsWith("Forex")
            ? error.message
            : "Forex prices are taking a short break right now. Crypto markets are open as usual, so check back on forex a little later.";
        notify();
      }
    }
  }
  forex = setTimeout(() => pollForex(run), FOREX_POLL_MS);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!socket) connect();
  if (forex === null && typeof window !== "undefined") {
    forex = setTimeout(() => pollForex(forexRun), 0);
  }
  if (!krakenSocket && typeof WebSocket !== "undefined") connectKraken();

  return () => {
    listeners.delete(listener);
    // Last subscriber gone (e.g. user navigated away): close the connections.
    if (listeners.size === 0) {
      socket?.close();
      socket = null;
      if (forex !== null) clearTimeout(forex);
      forex = null;
      const k = krakenSocket;
      krakenSocket = null;
      k?.close();
      forexRun++;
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
