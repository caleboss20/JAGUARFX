/**
 * Server only: fetch the news feeds and keep a cached copy, so every visitor
 * shares one download instead of each hitting the feeds.
 *
 *   Calendar   ForexFactory's free weekly feed (asks for at most a couple of
 *              requests every 5 minutes, so we refresh every 15 minutes)
 *   Headlines  Cointelegraph (crypto) and FXStreet (forex) RSS, refreshed
 *              every 5 minutes
 *
 * A feed that's down never breaks the page: we return what we have.
 */
import "server-only";
import { cacheLife } from "next/cache";
import { parseCalendar, type CalendarEvent } from "./calendar";
import { mergeHeadlines, parseRss, type Headline, type HeadlineTopic } from "./headlines";

const CALENDAR_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";

const FEEDS: { url: string; source: string; topic: HeadlineTopic }[] = [
  { url: "https://cointelegraph.com/rss", source: "Cointelegraph", topic: "crypto" },
  { url: "https://www.fxstreet.com/rss/news", source: "FXStreet", topic: "forex" },
];

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; JaguarNews/1.0)" };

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
        console.error(`[news] ${f.source}: ${String(error)}`);
        return [];
      }
    }),
  );
  const all = mergeHeadlines(...lists);
  if (!all.length) throw new Error("no headlines");
  return all.slice(0, 80);
}

/** null when the feed can't be reached right now. */
export async function getCalendar(): Promise<CalendarEvent[] | null> {
  try {
    return await cachedCalendar();
  } catch (error) {
    console.error(`[news] calendar: ${String(error)}`);
    return null;
  }
}

/** null when no feed can be reached right now. */
export async function getHeadlines(): Promise<Headline[] | null> {
  try {
    return await cachedHeadlines();
  } catch (error) {
    console.error(`[news] headlines: ${String(error)}`);
    return null;
  }
}
