/**
 * The news trade lock (optional, your choice in Settings > Trading):
 *   "warn"  a heads-up on the Trade screen before big news (the default)
 *   "lock"  no NEW orders from N minutes before a big report for your market
 *           until N minutes after it. Open trades and their stops keep working.
 * Trader freedom: off by default, any window you like, switch it back any time.
 */
import type { CalendarEvent } from "./calendar";
import { affects, currenciesFor } from "./calendar";

export const NEWS_LOCK_PREF = "jaguar-news-lock"; // "warn" | "lock"
export const NEWS_LOCK_MIN_PREF = "jaguar-news-lock-min";
export const NEWS_LOCK_CHOICES = [5, 10, 15, 30] as const;

/** The big report locking orders on this market right now, if any. */
export function newsLockEvent(
  events: CalendarEvent[],
  now: number,
  symbol: string,
  minutes: number,
): CalendarEvent | undefined {
  const cur = currenciesFor(symbol);
  const w = minutes * 60_000;
  return events.find(
    (e) => e.impact === "high" && e.at >= now - w && e.at <= now + w && affects(e, cur),
  );
}

/** The saved choice (outside React: the engine checks it when an order is placed). */
export function readNewsLock(): { lock: boolean; minutes: number } {
  try {
    const lock = localStorage.getItem(NEWS_LOCK_PREF) === "lock";
    const m = Number(localStorage.getItem(NEWS_LOCK_MIN_PREF));
    return { lock, minutes: NEWS_LOCK_CHOICES.includes(m as 5) ? m : 10 };
  } catch {
    return { lock: false, minutes: 10 };
  }
}

/** "No new orders until 14:40: US CPI at 14:30." */
export function newsLockMessage(e: CalendarEvent, minutes: number): string {
  const until = new Date(e.at + minutes * 60_000).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const at = new Date(e.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return `News lock: no new orders until ${until}. ${e.currency} ${e.title} at ${at}. You chose this in Settings.`;
}
