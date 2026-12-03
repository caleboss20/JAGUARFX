/**
 * Market headlines from RSS feeds (Cointelegraph for crypto, FXStreet for
 * forex). Pure functions, no I/O: news-sources.ts fetches the feeds on our
 * server and passes the XML here.
 *
 * A tiny RSS reader on purpose (no library): we only need each item's title,
 * link, time, short summary and picture.
 */

import { WATCHLIST } from "./quotes";

export type HeadlineTopic = "crypto" | "forex" | "stocks";

export type Headline = {
  id: string;
  title: string;
  url: string;
  /** Milliseconds since 1970 (UTC). */
  at: number;
  summary: string;
  image?: string;
  source: string;
  topic: HeadlineTopic;
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

/** Decode HTML entities: &amp; &#x2019; &#8217; &rsquo; ... */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[code.toLowerCase()] ?? all;
  });
}

/** Plain text from an RSS field: CDATA unwrapped, tags removed, entities decoded, spaces tidied. */
export function plainText(s: string): string {
  const unwrapped = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  return decodeEntities(unwrapped.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

const field = (item: string, tag: string) => {
  const m = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1] : "";
};

/** Picture for an item: media:content, enclosure, or the first <img> in the description. */
function imageOf(item: string): string | undefined {
  const tag =
    item.match(/<media:content[^>]*\burl="([^"]+)"/i) ??
    item.match(/<enclosure[^>]*\burl="([^"]+)"[^>]*type="image/i) ??
    item.match(/<enclosure[^>]*\btype="image[^"]*"[^>]*\burl="([^"]+)"/i) ??
    item.match(/<img[^>]*\bsrc="([^"]+)"/i);
  const url = tag ? decodeEntities(tag[1]) : undefined;
  return url && /^https:\/\//.test(url) ? url : undefined;
}

/** Read an RSS feed's items. Items with no title, link or time are skipped. */
export function parseRss(xml: string, source: string, topic: HeadlineTopic): Headline[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const out: Headline[] = [];
  for (const item of items) {
    const title = plainText(field(item, "title"));
    const url = plainText(field(item, "link"));
    const at = Date.parse(plainText(field(item, "pubDate")));
    if (!title || !/^https?:\/\//.test(url) || !Number.isFinite(at)) continue;
    let summary = plainText(field(item, "description"));
    if (summary.length > 280) summary = `${summary.slice(0, 277).trimEnd()}…`;
    out.push({ id: url, title, url, at, summary, image: imageOf(item), source, topic });
  }
  return out;
}

/** Newest first, with the same story (same link) only once. */
export function mergeHeadlines(...lists: Headline[][]): Headline[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .sort((a, b) => b.at - a.at)
    .filter((h) => (seen.has(h.id) ? false : (seen.add(h.id), true)));
}

/**
 * Words that tie a headline to a market. A headline about "Bitcoin" or "BTC"
 * matters for BTCUSDT; one about the "Fed" or "dollar" matters for anything
 * priced in USD.
 */
const MARKET_WORDS: Record<string, RegExp> = {
  BTC: /\b(bitcoin|btc)\b/i,
  ETH: /\b(ethereum|ether|eth)\b/i,
  SOL: /\b(solana|sol)\b/i,
  XRP: /\b(xrp|ripple)\b/i,
  BNB: /\b(bnb|binance coin)\b/i,
  DOGE: /\b(dogecoin|doge)\b/i,
  ADA: /\b(cardano|ada)\b/i,
  AVAX: /\b(avalanche|avax)\b/i,
  LINK: /\b(chainlink)\b/i,
  LTC: /\b(litecoin|ltc)\b/i,
  USD: /\b(usd|dollar|fed|fomc|powell|us (cpi|inflation|jobs|gdp)|nonfarm|nfp|treasury)\b/i,
  EUR: /\b(eur|euro|ecb|lagarde|eurozone)\b/i,
  GBP: /\b(gbp|pound|sterling|boe|bank of england|cable)\b/i,
  JPY: /\b(jpy|yen|boj|bank of japan)\b/i,
  AUD: /\b(aud|aussie|rba|australian)\b/i,
  NZD: /\b(nzd|kiwi|rbnz)\b/i,
  CAD: /\b(cad|loonie|boc|bank of canada)\b/i,
  CHF: /\b(chf|franc|snb)\b/i,
};

/** The names to look for in headlines for a market: BTCUSDT -> BTC (and USD); EUR_USD -> EUR, USD. */
export function marketWords(symbol: string): string[] {
  const s = symbol.toUpperCase();
  if (s.includes("_")) return s.split("_");
  const base = s.replace(/(USDT|USDC|BUSD|USD)$/, "");
  return [base, "USD"];
}

/** Is this headline about one of these markets (by name)? */
export function mentions(h: Pick<Headline, "title" | "summary">, words: string[]): boolean {
  const text = `${h.title} ${h.summary}`;
  return words.some((w) => {
    const re = MARKET_WORDS[w] ?? new RegExp(`\\b${w.replace(/[^A-Z0-9]/gi, "")}\\b`, "i");
    return re.test(text);
  });
}

const CURRENCIES = new Set(["USD", "EUR", "GBP", "JPY", "AUD", "NZD", "CAD", "CHF"]);

/**
 * Every market a headline mentions, at most 4: coins first (BTC, ETH), then
 * stocks, indices and commodities (AAPL, SPX, GOLD), then currencies (USD, EUR).
 */
export function headlineTags(h: Pick<Headline, "title" | "summary">): string[] {
  const text = `${h.title} ${h.summary}`;
  const keys = Object.keys(MARKET_WORDS);
  const coins = keys.filter((k) => !CURRENCIES.has(k) && MARKET_WORDS[k].test(text));
  const watch = WATCHLIST.filter((w) => w.group !== "forex" && w.words.test(text)).map((w) => w.id);
  const money = keys.filter((k) => CURRENCIES.has(k) && MARKET_WORDS[k].test(text));
  return [...coins, ...watch, ...money].slice(0, 4);
}

/**
 * Is this headline about THIS market ("why is it moving?")? A coin by its
 * name; a forex pair by its own name (EUR/USD, "euro") or its first
 * currency's news (EUR: ECB, Lagarde), not every dollar story; a stock,
 * index or commodity by its watchlist words.
 */
export function isAbout(h: Pick<Headline, "title" | "summary">, symbol: string): boolean {
  const text = `${h.title} ${h.summary}`;
  const item = WATCHLIST.find((w) => w.id === symbol || w.trade === symbol);
  if (item?.words.test(text)) return true;
  if (item && item.group !== "forex") return false;
  return mentions(h, focusWords(symbol));
}

/** Words that mean a headline is about THIS market: BTCUSDT -> BTC; EUR_USD -> EUR; USD_JPY -> JPY. */
export function focusWords(symbol: string): string[] {
  const s = symbol.toUpperCase();
  if (s.includes("_")) {
    const [base, quote] = s.split("_");
    return [base === "USD" ? quote : base];
  }
  return [s.replace(/(USDT|USDC|BUSD|USD)$/, "")];
}

/** "10 minutes ago", "2 days ago", "Nov 12": like TradingView's time column. */
export function timeAgo(ms: number, now: number): string {
  if (!now) return "";
  const min = Math.max(0, Math.round((now - ms) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  if (d < 8) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(ms).toLocaleDateString([], { month: "short", day: "numeric" });
}

/**
 * The story's picture from its web page (the og:image tag), for feeds whose
 * RSS has none (CNBC). Asks CNBC's image server for a small copy.
 */
export function pagePicture(html: string): string | undefined {
  const tag =
    html.match(/<meta[^>]+property=["']og:image["'][^>]*>/i)?.[0] ??
    html.match(/<meta[^>]+name=["']twitter:image["'][^>]*>/i)?.[0];
  const raw = tag?.match(/content=["']([^"']+)["']/i)?.[1];
  if (!raw) return undefined;
  const url = decodeEntities(raw);
  if (!/^https:\/\//.test(url)) return undefined;
  return url.includes("image.cnbcfm.com")
    ? url.replace(/([?&])w=\d+/, "$1w=480").replace(/([?&])h=\d+/, "$1h=270")
    : url;
}

/**
 * Where the browser should load a story's picture from. Cointelegraph blocks
 * its pictures on other sites, so those go through our /api/news/image.
 */
export function pictureSrc(url: string): string {
  return /^https:\/\/([a-z0-9-]+\.)*(ctmedia\.io|cointelegraph\.com)\//i.test(url)
    ? `/api/news/image?u=${encodeURIComponent(url)}`
    : url;
}
