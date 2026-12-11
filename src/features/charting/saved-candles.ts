/**
 * The last candles each chart showed, kept on this device. On a slow or broken
 * connection a chart you've opened before shows them at once, says so, and
 * swaps in the fresh ones when they arrive. A handful of charts, newest first.
 *
 * These are prices only. Trades, drawings and the journal live elsewhere.
 */
import { toBars, type VelaBar } from "./bars";

const KEY = "jaguar-candle-cache";
const CHARTS = 8;
const CANDLES = 500;

type Saved = { key: string; rows: unknown[] };
type Store = Pick<Storage, "getItem" | "setItem">;

const all = (store: Store): Saved[] => {
  try {
    const list = JSON.parse(store.getItem(KEY) ?? "[]") as Saved[];
    return Array.isArray(list) ? list.filter((c) => c && Array.isArray(c.rows)) : [];
  } catch {
    return [];
  }
};

export function readSaved(key: string, store: Store): VelaBar[] | null {
  const hit = all(store).find((c) => c.key === key);
  const bars = hit ? toBars(hit.rows).bars : [];
  return bars.length ? bars : null;
}

export function writeSaved(key: string, bars: readonly VelaBar[], store: Store) {
  if (!bars.length) return;
  const rows = bars
    .slice(-CANDLES)
    .map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume ?? 0]);
  const next = [{ key, rows }, ...all(store).filter((c) => c.key !== key)].slice(0, CHARTS);
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the chart just waits for the network next time.
  }
}

/** Saved candles on screen: fresh ones on the way, here now, or not coming. */
export type Freshness = "catching-up" | "arrived" | "stale";

const wait = (ms: number) => new Promise<null>((done) => setTimeout(() => done(null), ms));

/**
 * Fresh candles when they come quickly; otherwise the saved ones now, with
 * `tell` called as the fresh ones arrive (the next call returns them) or fail.
 */
export function freshOrSaved(
  tell: (key: string, state: Freshness) => void,
  store: Store,
  { slow = 1500, late = 15_000 } = {},
) {
  const arrived = new Map<string, VelaBar[]>();
  return async (key: string, fetchBars: () => Promise<VelaBar[]>): Promise<VelaBar[]> => {
    const ready = arrived.get(key);
    if (ready) {
      arrived.delete(key);
      return ready;
    }
    const fresh = fetchBars().then((bars) => {
      writeSaved(key, bars, store);
      return bars;
    });
    const saved = readSaved(key, store);
    if (!saved) return fresh;
    const soon = await Promise.race([fresh.catch(() => null), wait(slow)]);
    if (soon?.length) return soon;

    tell(key, "catching-up");
    const giveUp = setTimeout(() => tell(key, "stale"), late);
    void fresh.then(
      (bars) => {
        clearTimeout(giveUp);
        if (!bars.length) return tell(key, "stale");
        arrived.set(key, bars);
        tell(key, "arrived");
      },
      () => {
        clearTimeout(giveUp);
        tell(key, "stale");
      },
    );
    return saved;
  };
}
