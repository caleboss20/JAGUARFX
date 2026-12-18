/**
 * Items a feature can take in live when cloud sync brings a newer copy, so
 * the page doesn't have to reload.
 *
 * Cloud sync (cloud-sync.ts) writes what it pulls into localStorage, but a
 * feature that keeps its data in memory (the paper engine) wouldn't see it
 * until the page reloads. A reload every time another device changes
 * something is jarring on a trading screen, so such a feature registers here:
 * "these keys are mine, and this is how I re-read them". When every pulled
 * key has a taker, sync calls them and skips the reload; otherwise it reloads
 * as before. Kept apart from both sides so sync never imports a feature.
 */

type Taker = {
  /** Does this key belong to the feature? */
  owns: (key: string) => boolean;
  /** Re-read these keys from localStorage (they're already written there). */
  apply: (keys: string[]) => void;
};

const takers = new Set<Taker>();

/** Register a feature's live taker. Returns how to remove it. */
export function takeLive(owns: Taker["owns"], apply: Taker["apply"]): () => void {
  const t = { owns, apply };
  takers.add(t);
  return () => void takers.delete(t);
}

/**
 * Hand newly pulled keys to their takers. True when every key had one (no
 * reload needed); false, and nothing applied, when any key has none.
 */
export function applyLive(keys: string[]): boolean {
  if (keys.length === 0) return true;
  const list = [...takers];
  const byTaker = new Map<Taker, string[]>();
  for (const key of keys) {
    const t = list.find((x) => x.owns(key));
    if (!t) return false;
    byTaker.set(t, [...(byTaker.get(t) ?? []), key]);
  }
  for (const [t, ks] of byTaker) t.apply(ks);
  return true;
}
