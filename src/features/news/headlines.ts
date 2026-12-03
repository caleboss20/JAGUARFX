/**
 * Market headlines from RSS feeds (Cointelegraph for crypto, FXStreet for
 * forex). Pure functions, no I/O: news-sources.ts fetches the feeds on our
 * server and passes the XML here.
 *
 * A tiny RSS reader on purpose (no library): we only need each item's title,
 * link, time, short summary and picture.
 */

export type HeadlineTopic = "crypto" | "forex";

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
  XAU: /\b(gold|xau)\b/i,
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

/** Every market a headline mentions (BTC, ETH, USD, EUR...), coins first, at most 4. */
export function headlineTags(h: Pick<Headline, "title" | "summary">): string[] {
  const text = `${h.title} ${h.summary}`;
  return Object.keys(MARKET_WORDS)
    .filter((k) => MARKET_WORDS[k].test(text))
    .slice(0, 4);
}

/** Words that mean a headline is about THIS market ("why is it moving?"): BTCUSDT -> BTC; EUR_USD -> EUR, USD. */
export function focusWords(symbol: string): string[] {
  const s = symbol.toUpperCase();
  if (s.includes("_")) return s.split("_");
  return [s.replace(/(USDT|USDC|BUSD|USD)$/, "")];
}
