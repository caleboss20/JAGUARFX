/**
 * Talking to you before big news, like a careful mentor (pure, tested).
 *
 * Two moments for each high-impact report that moves a market you trade:
 *   "soon"  NEWS_ALERT_SOON_MS before: what's coming, what the spread will
 *           do, and the advice most professionals follow: don't open new
 *           trades until it's out and prices calm down
 *   "wide"  when the spread actually widens (news-spread.ts): it's happening
 *           now, a tight stop can be hit by the spread alone, wait it out
 *
 * Advice, never a block (a news lock is a separate, optional setting).
 * news-watcher.tsx shows these as a toast and, with the tab in the
 * background, a desktop notification.
 */
import { marketInfo } from "@/features/market/symbols";
import {
  NEWS_AFTER_MS,
  NEWS_BEFORE_MS,
  newsFactor,
  type SpreadEvent,
} from "@/features/trade/news-spread";
import { affects, countdown, currenciesFor } from "./calendar";

/** The first heads-up comes this long before a big report. */
export const NEWS_ALERT_SOON_MS = 15 * 60_000;
/** Days of past trades that count as "markets you trade". */
export const TRADED_RECENTLY_DAYS = 7;

export type NewsStage = "soon" | "wide";

export type NewsAlert = {
  /** Event + stage: each is told once. */
  key: string;
  stage: NewsStage;
  event: SpreadEvent;
  /** Your markets this report moves. */
  symbols: string[];
};

/**
 * Markets you trade: open trades and orders first, then markets you closed a
 * trade on in the last TRADED_RECENTLY_DAYS, without repeats.
 */
export function marketsYouTrade(
  open: { symbol: string }[],
  closed: { symbol: string; closedAt: number }[],
  now: number,
): string[] {
  const since = now - TRADED_RECENTLY_DAYS * 86_400_000;
  return [
    ...new Set([
      ...open.map((x) => x.symbol),
      ...closed.filter((t) => t.closedAt >= since).map((t) => t.symbol),
    ]),
  ];
}

const eventKey = (e: SpreadEvent) => `${e.currency}|${e.at}|${e.title}`;

/** Alerts due now that haven't been told yet (`told` holds their keys). */
export function newsAlertsDue(
  events: SpreadEvent[],
  now: number,
  symbols: string[],
  told: ReadonlySet<string>,
): NewsAlert[] {
  const out: NewsAlert[] = [];
  for (const e of events) {
    if (e.impact !== "high") continue;
    const mine = symbols.filter((s) => affects(e, currenciesFor(s)));
    if (!mine.length) continue;
    const wide = now >= e.at - NEWS_BEFORE_MS && now < e.at + NEWS_AFTER_MS;
    const soon = !wide && now < e.at && e.at - now <= NEWS_ALERT_SOON_MS;
    const stage: NewsStage | null = wide ? "wide" : soon ? "soon" : null;
    if (!stage) continue;
    const key = `${eventKey(e)}|${stage}`;
    if (!told.has(key)) out.push({ key, stage, event: e, symbols: mine });
  }
  return out;
}

const nameOf = (symbol: string) => marketInfo(symbol)?.displayName ?? symbol;

/** "EUR/USD about 5x, GBP/JPY about 8x": how much wider each market gets. */
function widerWords(symbols: string[]): string {
  return symbols.map((s) => `${nameOf(s)} about ${newsFactor(s)}×`).join(", ");
}

/** The words of an alert, plain and direct. */
export function newsAlertWords(
  a: Pick<NewsAlert, "stage" | "event" | "symbols">,
  now: number,
  /** Markets where you have a trade or order open right now. */
  openSymbols: string[] = [],
): { title: string; body: string } {
  const { event: e } = a;
  const yours = a.symbols.filter((s) => openSymbols.includes(s));
  const openNote = yours.length
    ? ` You have a trade or order open on ${yours.map(nameOf).join(", ")}: make sure its stop has room, or close it before the news.`
    : "";
  const minutesBefore = NEWS_BEFORE_MS / 60_000;
  const minutesAfter = NEWS_AFTER_MS / 60_000;
  if (a.stage === "soon")
    return {
      title: `Big news ${countdown(e.at, now)}: ${e.title}`,
      body:
        `From ${minutesBefore} minutes before until ${minutesAfter} minutes after, spreads widen (${widerWords(a.symbols)}) and prices can jump in seconds. ` +
        `Best not to open new trades until it's out and prices calm down.${openNote}`,
    };
  return {
    title: `Spreads are wide now: ${e.title}`,
    body:
      `Spreads are wider than normal for the next few minutes (${widerWords(a.symbols)}). A tight stop can be hit by the spread alone, and orders fill worse. ` +
      `Wait it out: no new trades until prices calm down.${openNote}`,
  };
}
