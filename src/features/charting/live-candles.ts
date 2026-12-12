/**
 * The newest candle, live: ONE connection per market and timeframe, shared by
 * every chart that shows it. It opens with the first chart and closes with the
 * last one.
 *
 *   Crypto  Binance: the candle stream (exact values, every ~2 s) plus every
 *           single trade, played out smoothly (playback.ts)
 *   Forex   the prices Jaguar already receives (live-store.ts); there is no
 *           candle stream, so the candle is built from those prices
 */
import { getLiveTick, onLiveTicks } from "@/features/market/live-store";
import { BINANCE_WS_URL, forexOpen, isForex, type IntervalSpec } from "@/features/market/symbols";
import { applyPrice, mergeBars, toBar, type VelaBar } from "./bars";
import { Playback } from "./playback";
import { createPriceGuard } from "@/features/market/price-guard";

type Listener = (bar: VelaBar) => void;
type Feed = { listeners: Set<Listener>; last: VelaBar | null; stop: () => void };

const feeds = new Map<string, Feed>();
/** The newest small candles loaded with the history: what a merged live candle starts from. */
const tails = new Map<string, VelaBar[]>();
const RETRY_MS = [1000, 2000, 5000, 10_000];

const keyOf = (symbol: string, spec: IntervalSpec) => `${symbol}|${spec.value}`;

/** Called with each fresh history, so the live candle continues from it. */
export function seedLive(symbol: string, spec: IntervalSpec, base: VelaBar[]) {
  if (base.length) tails.set(keyOf(symbol, spec), base.slice(-(spec.factor + 1)));
}

/** How many price connections are open (shown on the test page). */
export const liveFeedCount = () => feeds.size;

export function subscribeLive(symbol: string, spec: IntervalSpec, onBar: Listener): () => void {
  const key = keyOf(symbol, spec);
  let feed = feeds.get(key);
  if (!feed) {
    feed = { listeners: new Set(), last: null, stop: () => {} };
    feeds.set(key, feed);
    feed.stop = start(symbol, spec, key, feed);
  } else if (feed.last) onBar(feed.last);
  feed.listeners.add(onBar);
  return () => {
    feed.listeners.delete(onBar);
    if (feed.listeners.size || feeds.get(key) !== feed) return;
    feeds.delete(key);
    feed.stop();
  };
}

function start(symbol: string, spec: IntervalSpec, key: string, feed: Feed): () => void {
  const merged = spec.factor > 1;
  const merge = (bars: VelaBar[]) => (merged ? mergeBars(bars, spec.ms, spec.months) : bars);
  let base = tails.get(key) ?? [];
  let bar = merge(base).at(-1) ?? null;
  /** Time of the newest trade drawn. */
  let tradeAt = 0;

  const emit = (next: VelaBar) => {
    if (bar && next.time < bar.time) return; // never go back to an older candle
    bar = next;
    feed.last = next;
    for (const l of feed.listeners) l(next);
  };
  // The chart's own stream is outside data too: the same guard as the engine's
  // prices, starting from the last candle loaded, so a broken price can't draw a spike.
  const guard = createPriceGuard(isForex(symbol) ? "forex" : "crypto");
  guard.anchor(bar?.close);
  const onPrice = (price: number, at: number) => {
    if (!bar || !guard.accept(price)) return;
    tradeAt = Math.max(tradeAt, at);
    const next = applyPrice(bar, price, at, spec.ms);
    if (next !== bar) emit(next);
  };

  if (isForex(symbol)) {
    let last = 0;
    return onLiveTicks(() => {
      const price = getLiveTick(symbol)?.price;
      // Closed at the weekend: a repeated price must not open a new candle.
      if (!price || price === last || !forexOpen(Date.now())) return;
      last = price;
      onPrice(price, Date.now());
    });
  }

  const playback = new Playback();
  let frame = 0;
  const play = () => {
    frame = 0;
    let moved = bar;
    for (const t of playback.due()) {
      if (!moved) break;
      if (!guard.accept(t.price)) continue;
      tradeAt = Math.max(tradeAt, t.at);
      moved = applyPrice(moved, t.price, t.at, spec.ms);
    }
    if (moved && moved !== bar) emit(moved); // one redraw per frame, however many trades
    if (playback.waiting) frame = requestAnimationFrame(play);
  };

  const onCandle = (k: Record<string, unknown>, sentAt: number) => {
    const small = toBar([k.t, k.o, k.h, k.l, k.c, k.v]);
    if (!small) return;
    if (base.at(-1)?.time === small.time) base = [...base.slice(0, -1), small];
    else if (!base.length || small.time > base.at(-1)!.time) base = [...base, small];
    base = base.slice(-(spec.factor + 1));
    const exact = merge(base).at(-1)!;
    if (!bar || exact.time > bar.time) {
      // Trades still waiting belong to the candle on screen: let them finish it.
      if (!bar || !playback.waiting) emit(exact);
      return;
    }
    if (exact.time < bar.time) return;
    // Keep what newer trades already showed; the candle message can be behind.
    emit({
      ...exact,
      high: Math.max(exact.high, bar.high),
      low: Math.min(exact.low, bar.low),
      close: sentAt >= tradeAt && !playback.waiting ? exact.close : bar.close,
    });
  };

  const name = symbol.toLowerCase();
  const streams = `${name}@kline_${spec.api}${spec.months ? "" : `/${name}@trade`}`;
  let socket: WebSocket | null = null;
  let retry: number | undefined;
  let tries = 0;
  let stopped = false;
  const connect = () => {
    socket = new WebSocket(`${BINANCE_WS_URL}?streams=${streams}`);
    socket.onopen = () => (tries = 0);
    socket.onmessage = (event) => {
      let data: Record<string, unknown> | undefined;
      try {
        data = (JSON.parse(String(event.data)) as { data?: Record<string, unknown> }).data;
      } catch {
        return;
      }
      if (!data) return;
      if (data.k && typeof data.k === "object")
        onCandle(data.k as Record<string, unknown>, Number(data.E) || 0);
      else if ("p" in data) {
        playback.push(Number(data.p), Number(data.T));
        if (!frame) frame = requestAnimationFrame(play);
      }
    };
    socket.onclose = () => {
      if (stopped) return;
      retry = window.setTimeout(connect, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
    };
  };
  connect();
  return () => {
    stopped = true;
    window.clearTimeout(retry);
    cancelAnimationFrame(frame);
    socket?.close();
  };
}
