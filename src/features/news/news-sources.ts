/**
 * Server only: fetch the news feeds and keep a cached copy, so every visitor
 * shares one download instead of each hitting the feeds.
 *
 *   Calendar   ForexFactory's free weekly feed (asks for at most a couple of
 *              requests every 5 minutes, so we refresh every 15 minutes)
 *   Headlines  RSS from Cointelegraph + Decrypt (crypto), FXStreet (forex),
 *              CNBC + MarketWatch (stocks and markets), refreshed every 5 minutes
 *   Quotes     Yahoo Finance chart data for the watchlist (stocks, indices,
 *              commodities, forex), refreshed every minute
 *
 * A feed that's down never breaks the page: we return what we have.
 * Feeds that are slow or down are skipped and logged as warnings (not
 * errors): one site timing out is normal, not a bug.
 */
import "server-only";
import { cacheLife } from "next/cache";
import { parseCalendar, type CalendarEvent } from "./calendar";
import {
  mergeHeadlines,
  pagePicture,
  parseRss,
  type Headline,
  type HeadlineTopic,
} from "./headlines";
import { parseYahooChart, WATCHLIST, type Quote } from "./quotes";

const CALENDAR_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";

const FEEDS: { url: string; source: string; topic: HeadlineTopic }[] = [
  { url: "https://cointelegraph.com/rss", source: "Cointelegraph", topic: "crypto" },
  { url: "https://decrypt.co/feed", source: "Decrypt", topic: "crypto" },
  { url: "https://www.fxstreet.com/rss/news", source: "FXStreet", topic: "forex" },
  { url: "https://www.cnbc.com/id/100003114/device/rss/rss.html", source: "CNBC", topic: "stocks" },
  {
    url: "https://feeds.marketwatch.com/marketwatch/topstories/",
    source: "MarketWatch",
    topic: "stocks",
  },
];

const HEADERS = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) JaguarNews/1.0" };

/** The start of a web page (its <head>), enough to find the story's picture. */
async function fetchHead(url: string, maxBytes = 200_000): Promise<string> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12_000) });
  if (!res.ok || !res.body) throw new Error(`${url} answered ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  while (html.length < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
    if (pagePicture(html) || html.includes("</head>")) break;
  }
  await reader.cancel().catch(() => {});
  return html;
}

/** Fill in pictures for stories whose feed has none, a few pages at a time. */
async function addPictures(items: Headline[]): Promise<void> {
  const missing = items.filter((h) => !h.image).slice(0, 40);
  for (let i = 0; i < missing.length; i += 8) {
    await Promise.all(
      missing.slice(i, i + 8).map(async (h) => {
        try {
          h.image = pagePicture(await fetchHead(h.url));
        } catch {
          // No picture; the row shows the source's badge instead.
        }
      }),
    );
  }
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

/**
 * Cached calendar. A failed download THROWS instead of returning an empty
 * list, so the failure isn't cached: the route answers 503, the page keeps
 * what it has, and the next request tries the feed again.
 */
async function cachedCalendar(): Promise<CalendarEvent[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 86_400 });
  const events = parseCalendar(JSON.parse(await fetchText(CALENDAR_URL)));
  if (!events.length) throw new Error("empty calendar");
  return events;
}

/** Cached headlines. One feed down still caches the other; all down throws (not cached). */
async function cachedHeadlines(): Promise<Headline[]> {
  "use cache";
  cacheLife({ stale: 120, revalidate: 300, expire: 86_400 });
  const lists = await Promise.all(
    FEEDS.map(async (f) => {
      try {
        return parseRss(await fetchText(f.url), f.source, f.topic);
      } catch (error) {
        console.warn(`[news] ${f.source}: ${String(error)}`);
        return [];
      }
    }),
  );
  const all = mergeHeadlines(...lists).slice(0, 150);
  if (!all.length) throw new Error("no headlines");
  await addPictures(all);
  return all;
}

/** Watchlist prices. Markets that fail are left out; all failing throws (not cached). */
async function cachedQuotes(): Promise<Quote[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3_600 });
  // A few at a time, each tried on both Yahoo servers: many at once on a slow
  // connection left gaps ("—") in the table.
  const quotes: (Quote | null)[] = [];
  for (let i = 0; i < WATCHLIST.length; i += 6) {
    quotes.push(...(await Promise.all(WATCHLIST.slice(i, i + 6).map(yahooQuote))));
  }
  const ok = quotes.filter((q): q is Quote => q !== null);
  if (!ok.length) throw new Error("no quotes");
  return ok;
}

async function yahooQuote(w: (typeof WATCHLIST)[number]): Promise<Quote | null> {
  for (const host of ["query1", "query2"]) {
    try {
      const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(w.yahoo)}?range=1d&interval=1d`;
      const q = parseYahooChart(w.id, JSON.parse(await fetchText(url)));
      if (q) return q;
    } catch {
      // try the other server
    }
  }
  return null;
}

/** null when no price can be reached right now. */
export async function getQuotes(): Promise<Quote[] | null> {
  try {
    return await cachedQuotes();
  } catch (error) {
    console.warn(`[news] quotes: ${String(error)}`);
    return null;
  }
}

/** null when the feed can't be reached right now. */
export async function getCalendar(): Promise<CalendarEvent[] | null> {
  try {
    return await cachedCalendar();
  } catch (error) {
    console.warn(`[news] calendar: ${String(error)}`);
    return null;
  }
}

/** null when no feed can be reached right now. */
export async function getHeadlines(): Promise<Headline[] | null> {
  try {
    return await cachedHeadlines();
  } catch (error) {
    console.warn(`[news] headlines: ${String(error)}`);
    return null;
  }
}
