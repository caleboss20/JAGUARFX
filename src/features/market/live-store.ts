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
import { BINANCE_WS_URL, FOREX_SYMBOLS, isForex, setLiveRates, TICKER_SYMBOLS } from "./symbols";
import {
  feedConnected,
  feedMessage,
  markGap,
  setOnline,
  sourceSlowSince,
  updateFeeds,
  type FeedSource,
} from "./feed-health";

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
import { createPriceGuard, isPossiblePrice, readMessage, type PriceGuard } from "./price-guard";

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
    | { e: "trade"; s: string; p: string; T: number; t: number };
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
/** Last trade number per symbol: Binance numbers trades, so a jump = trades missed. */
const tradeIds = new Map<string, number>();
/** Arrival time of the last trade per symbol (where a hole starts). */
const tradeSeenAt = new Map<string, number>();
let pending: ReturnType<typeof setTimeout> | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

// ---- Helper rates for cross pairs (symbols.ts quoteToUsd) ----
// GBP/JPY's yen become dollars with USD/JPY, EUR/GBP's pounds with GBP/USD.
// The live price is used; until it arrives after a reload, the last one seen
// on this device (at most RATE_MAX_AGE_MS old). Nothing older is ever used.

/** The helper markets cross pairs need. */
const HELPERS = new Set<string>(
  FOREX_SYMBOLS.flatMap((m) => ("cross" in m && m.cross ? [m.cross.via] : [])),
);
/** This device's last helper rates (not account data: see DEVICE_KEYS). */
export const LAST_RATES_KEY = "jaguar-fx-last";
/** A saved rate older than this isn't used (a weekend's last price still counts on Monday morning). */
const RATE_MAX_AGE_MS = 3 * 86_400_000;
/** Save the latest rate at most this often. */
const RATE_SAVE_MS = 30_000;
let ratesSavedAt = 0;
const lastRates = new Map<string, { price: number; at: number }>();

function rememberRate(symbol: string, price: number) {
  if (!(price > 0)) return;
  const isNew = !lastRates.has(symbol);
  lastRates.set(symbol, { price, at: Date.now() });
  // A helper seen for the first time is saved at once; after that, every RATE_SAVE_MS.
  if (!isNew && Date.now() - ratesSavedAt < RATE_SAVE_MS) return;
  ratesSavedAt = Date.now();
  try {
    localStorage.setItem(LAST_RATES_KEY, JSON.stringify(Object.fromEntries(lastRates)));
  } catch {
    // Storage blocked: the live rate still works this visit.
  }
}

function savedRate(symbol: string): number | undefined {
  if (!lastRates.size) {
    try {
      const saved = JSON.parse(localStorage.getItem(LAST_RATES_KEY) ?? "{}") as Record<
        string,
        { price?: unknown; at?: unknown }
      >;
      for (const [k, v] of Object.entries(saved))
        if (typeof v?.price === "number" && typeof v?.at === "number")
          lastRates.set(k, { price: v.price, at: v.at });
    } catch {
      // Damaged or blocked: wait for the live rate.
    }
  }
  const r = lastRates.get(symbol);
  return r && r.price > 0 && Date.now() - r.at < RATE_MAX_AGE_MS ? r.price : undefined;
}

if (typeof window !== "undefined")
  setLiveRates((symbol) => ticks.get(symbol)?.price ?? savedRate(symbol));

/** Busy markets send many trades a second: redraw at most every 50 ms. */
function scheduleNotify() {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    notify();
  }, 50);
}

/**
 * Every live price passes the price guard first (price-guard.ts): a broken
 * message (0, negative, text, an impossible jump) is skipped, so it can never
 * fill a stop or a target in the paper engine.
 */
const guards = new Map<string, PriceGuard>();
/** When each market last warned about dropped prices (one warning a minute at most). */
const lastGuardWarning = new Map<string, number>();
const GUARD_WARNING_GAP_MS = 60_000;
function guardFor(symbol: string): PriceGuard {
  let guard = guards.get(symbol);
  if (!guard) {
    guard = createPriceGuard(isForex(symbol) ? "forex" : "crypto");
    guards.set(symbol, guard);
  }
  return guard;
}
function priceOk(symbol: string, price: unknown): price is number {
  const guard = guardFor(symbol);
  if (guard.accept(price)) return true;
  const now = Date.now();
  if (now - (lastGuardWarning.get(symbol) ?? 0) >= GUARD_WARNING_GAP_MS) {
    lastGuardWarning.set(symbol, now);
    console.warn(
      `[prices] ${symbol}: skipped a price that can't be right (${guard.dropped()} so far)`,
    );
  }
  return false;
}

/** Binance symbols we asked for: anything else in a message is ignored. */
const BINANCE_STREAMS = new Set<string>([...TICKER_SYMBOLS.map((m) => m.symbol), GOLD_STREAM]);

function setTick(symbol: string, price: number, pushHistory: boolean) {
  if (!priceOk(symbol, price)) return;
  if (HELPERS.has(symbol)) rememberRate(symbol, price);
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
  if (!info || !priceOk(symbol, mid)) return;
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
  ws.onopen = () => {
    feedConnected("kraken", true);
    ws.send(
      JSON.stringify({
        method: "subscribe",
        params: { channel: "ticker", symbol: Object.keys(KRAKEN_LIVE), event_trigger: "bbo" },
      }),
    );
  };
  ws.onmessage = (event) => {
    // Every message counts, Kraken's once-a-second heartbeat too: silence = hung.
    feedMessage("kraken", Date.now());
    const m = readMessage(event.data) as {
      channel?: string;
      data?: { symbol: string; bid: number; ask: number }[];
    } | null;
    if (!m || m.channel !== "ticker" || !Array.isArray(m.data)) return;
    for (const t of m.data) {
      const symbol = Object.hasOwn(KRAKEN_LIVE, t?.symbol) ? KRAKEN_LIVE[t.symbol] : undefined;
      if (symbol) setForexPrice(symbol, (t.bid + t.ask) / 2, Date.now());
    }
  };
  ws.onclose = () => {
    if (krakenSocket !== ws) return; // closed on purpose
    feedConnected("kraken", false);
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
  const ws = new WebSocket(`${BINANCE_WS_URL}?streams=${streams}`);
  socket = ws;
  ws.onopen = () => feedConnected("binance", true);
  ws.onclose = () => {
    if (socket !== ws) return; // closed on purpose
    feedConnected("binance", false);
    socket = null;
    setTimeout(() => {
      if (listeners.size > 0 && !socket) connect();
    }, 2000);
  };

  ws.onmessage = (event) => {
    const data = (readMessage(event.data) as StreamMessage | null)?.data;
    if (!data || !BINANCE_STREAMS.has(data.s)) return; // broken, or a market we didn't ask for
    const now = Date.now();
    // How late is it? Trades carry their own time, the summary its event time.
    feedMessage("binance", now, data.e === "trade" ? data.T : data.E);
    if (data.e === "trade" && data.t !== undefined) {
      const prev = tradeIds.get(data.s);
      const sym = data.s === GOLD_STREAM ? "XAU_USD" : data.s;
      // Trades missed in between: prices since the last one must be replayed.
      if (prev !== undefined && data.t > prev + 1) markGap(sym, tradeSeenAt.get(sym) ?? now);
      if (prev === undefined || data.t > prev) tradeIds.set(data.s, data.t);
      tradeSeenAt.set(sym, now);
    }
    if (data.s === GOLD_STREAM) {
      if (data.e === "trade") setForexPrice("XAU_USD", Number(data.p), data.T);
      return;
    }
    if (data.e === "trade") {
      if (data.T < (tradeTimes.get(data.s) ?? 0)) return;
      tradeTimes.set(data.s, data.T);
      setTick(data.s, Number(data.p), false);
    } else {
      const open = Number(data.o);
      if (isPossiblePrice(open)) opens.set(data.s, open);
      volumes.set(data.s, Number(data.q));
      // Keep the newer trade price if trades are ahead of this once-a-second summary.
      const kept = ticks.get(data.s)?.price;
      const newer = kept !== undefined && (tradeTimes.get(data.s) ?? 0) > data.E;
      setTick(data.s, newer ? kept : Number(data.c), true);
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
      feedMessage("server", Date.now());
      for (const [s, o] of Object.entries(data.opens ?? {}))
        if (isPossiblePrice(o)) opens.set(s, o);
      for (const { s, b, a, t } of data.prices) {
        // A live feed is already pricing this market: keep its fresher prices.
        if (Date.now() - (liveAt.get(s) ?? 0) < 15_000) continue;
        // Bid and ask must both be prices, in the right order, and pass the guard.
        if (!isPossiblePrice(b) || !isPossiblePrice(a) || a < b || !priceOk(s, (b + a) / 2))
          continue;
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

/** Forex pairs with no live exchange feed: priced by our server every few seconds. */
const SERVER_PRICED = FOREX_SYMBOLS.map((m) => m.symbol as string).filter(
  (s) => s !== "XAU_USD" && !Object.values(KRAKEN_LIVE).includes(s),
);

/** Which feed prices each market: crypto and gold on Binance, four pairs on Kraken, the rest our server. */
export function sourceOf(symbol: string): FeedSource {
  if (Object.values(KRAKEN_LIVE).includes(symbol)) return "kraken";
  if (SERVER_PRICED.includes(symbol)) return "server";
  return "binance";
}
const symbolsOf = (s: FeedSource) =>
  s === "kraken"
    ? Object.values(KRAKEN_LIVE)
    : s === "server"
      ? SERVER_PRICED
      : [...TICKER_SYMBOLS.map((m) => m.symbol), "XAU_USD"];

/** Feed health: which sources are slow right now (a new object only when it changes). */
let health: { slow: FeedSource[]; at: number } = { slow: [], at: 0 };
const healthListeners = new Set<() => void>();
let healthTimer: ReturnType<typeof setInterval> | null = null;

function checkHealth() {
  const now = Date.now();
  if (typeof navigator !== "undefined") setOnline(navigator.onLine);
  if (updateFeeds(now, symbolsOf)) {
    health = {
      slow: (["binance", "kraken", "server"] as const).filter(
        (s) => sourceSlowSince(s) !== undefined,
      ),
      at: now,
    };
    healthListeners.forEach((l) => l());
  }
  // Hung for a while: a fresh connection is often quicker than waiting.
  const b = sourceSlowSince("binance");
  if (b !== undefined && now - b > 10_000 && socket && now - lastReconnect > 10_000) {
    lastReconnect = now;
    const old = socket;
    socket = null;
    old.close();
    connect();
  }
}
let lastReconnect = 0;

function subscribeHealth(listener: () => void) {
  healthListeners.add(listener);
  const off = subscribe(() => {});
  return () => {
    healthListeners.delete(listener);
    off();
  };
}

/** Which price feeds are slow right now (for the "connection is slow" screen). */
export function useFeedHealth() {
  return useSyncExternalStore(
    subscribeHealth,
    () => health,
    () => health,
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!socket) connect();
  if (!healthTimer && typeof window !== "undefined") healthTimer = setInterval(checkHealth, 1000);
  if (forex === null && typeof window !== "undefined") {
    forex = setTimeout(() => pollForex(forexRun), 0);
  }
  if (!krakenSocket && typeof WebSocket !== "undefined") connectKraken();

  return () => {
    listeners.delete(listener);
    // Last subscriber gone (e.g. user navigated away): close the connections.
    if (listeners.size === 0) {
      const b = socket;
      socket = null;
      b?.close();
      if (healthTimer) clearInterval(healthTimer);
      healthTimer = null;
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
    if (!ticks.has(q.symbol) && isPossiblePrice(q.price)) {
      guardFor(q.symbol).anchor(q.price); // our own server's quote: a trusted starting point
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
