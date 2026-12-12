/**
 * Live best bid / best ask per market, from Binance's `bookTicker` stream,
 * shared by everything that needs it (one connection per market).
 *
 * Binance pushes a message every time either side changes: 80 a second for
 * BTC on a quiet day, hundreds in a fast move. Redrawing the trade screen for
 * each one made the screen fall behind the market, so a price you clicked
 * could already be old. Now every message is KEPT (latestBook, read by an
 * order the moment it's placed), but the screen is told at most once every
 * BOOK_DRAW_MS: about ten updates a second, smooth to the eye and light.
 *
 * Exchange data is untrusted: a message that isn't a sane bid / ask is ignored.
 * Browser-only (WebSocket); the hook lives in use-book-ticker.ts.
 */
import type { BookQuote } from "@/features/trade/fresh-quote";
import { BINANCE_WS_SINGLE_URL } from "./symbols";

/** Tell the screen about new prices at most this often (ms). */
export const BOOK_DRAW_MS = 100;

const latest = new Map<string, BookQuote>();
/** What the screen shows: replaced (new object) at most every BOOK_DRAW_MS. */
const shown = new Map<string, BookQuote>();
const listeners = new Map<string, Set<() => void>>();
const sockets = new Map<string, WebSocket>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function draw(symbol: string) {
  timers.delete(symbol);
  const q = latest.get(symbol);
  if (!q) return;
  // Most messages only change the amount waiting at the best price, not the
  // price: nothing on screen changes, so nothing is redrawn.
  const was = shown.get(symbol);
  if (was && was.bid === q.bid && was.ask === q.ask) return;
  shown.set(symbol, q);
  listeners.get(symbol)?.forEach((l) => l());
}

function onQuote(symbol: string, bid: number, ask: number) {
  if (!(bid > 0) || !(ask >= bid)) return; // not a sane quote: ignore it
  latest.set(symbol, { bid, ask, at: Date.now() });
  if (!timers.has(symbol))
    timers.set(
      symbol,
      setTimeout(() => draw(symbol), BOOK_DRAW_MS),
    );
}

function open(symbol: string) {
  const socket = new WebSocket(`${BINANCE_WS_SINGLE_URL}/${symbol.toLowerCase()}@bookTicker`);
  socket.onmessage = (event) => {
    try {
      const { b, a } = JSON.parse(event.data) as { b?: unknown; a?: unknown };
      onQuote(symbol, Number(b), Number(a));
    } catch {
      // A damaged message: wait for the next one.
    }
  };
  // A dropped connection reopens while anyone is still listening.
  socket.onclose = () => {
    if (sockets.get(symbol) !== socket) return;
    sockets.delete(symbol);
    if (listeners.get(symbol)?.size) setTimeout(() => ensure(symbol), 1_000);
  };
  sockets.set(symbol, socket);
}

function ensure(symbol: string) {
  if (!sockets.has(symbol) && listeners.get(symbol)?.size) open(symbol);
}

/** Listen to one market's bid / ask (opens the shared connection). Returns stop. */
export function subscribeBook(symbol: string, onChange: () => void): () => void {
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
  };
}

/** What the screen shows (changes at most every BOOK_DRAW_MS). */
export const shownBook = (symbol: string): BookQuote | undefined => shown.get(symbol);

/** The newest bid / ask received, for an order being placed right now. */
export const latestBook = (symbol: string): BookQuote | undefined => latest.get(symbol);
