/**
 * The in-app reader: a news story's text, tidied for reading inside Jaguar.
 * Pure functions, no I/O. news-sources.ts downloads the page and pulls the
 * story out with Mozilla Readability (the engine behind Firefox's Reader
 * View); this file cleans what it finds.
 *
 * Text only, on purpose: we never put another site's HTML on our page.
 */

export type ArticleBlock = { kind: "p" | "h" | "li" | "quote"; text: string };

export type Article = {
  url: string;
  title: string;
  byline?: string;
  blocks: ArticleBlock[];
  /** Roughly how long it takes to read, in minutes. */
  minutes: number;
};

/** Only stories from the sites we read can be opened in the reader. */
const NEWS_HOSTS = [
  "cointelegraph.com",
  "decrypt.co",
  "fxstreet.com",
  "cnbc.com",
  "marketwatch.com",
  "ctmedia.io",
  "fxsstatic.com",
  "cnbcfm.com",
  "mktw.net",
];

export function isNewsUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      NEWS_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
    );
  } catch {
    return false;
  }
}

/** Lines that are page furniture, not the story ("watch now", share buttons...). */
const JUNK =
  /^(watch now|video\b.*\d:\d\d|advertisement|sponsored|share this|share on|follow us|sign up|subscribe|newsletter|read more|more on the subject|related:|latest news ?published|add decrypt as|start every day with|disclaimer|cookie|all rights reserved|©)/i;

/** Where a site's own extras begin (FXStreet's price tables and FAQs): stop there. */
const END = /^(us dollar price today|.*price today$|.*\bfaqs?$|frequently asked questions)/i;

/** Tidy the story's blocks: drop furniture, repeats and the site's trailing extras. */
export function cleanBlocks(blocks: ArticleBlock[], title = ""): ArticleBlock[] {
  const out: ArticleBlock[] = [];
  const seen = new Set<string>();
  const sameAsTitle = title.trim().toLowerCase();
  for (const b of blocks) {
    const text = b.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (END.test(text) && out.length > 2) break;
    if (JUNK.test(text)) continue;
    if (text.toLowerCase() === sameAsTitle) continue;
    // Very short paragraphs are usually labels or buttons; keep short headings.
    if (b.kind === "p" && text.length < 30 && !/[.!?"”]$/.test(text)) continue;
    // One-word list items are topic tags ("DeFi", "Industry").
    if (b.kind === "li" && !text.includes(" ")) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    out.push({ kind: b.kind, text });
  }
  return out.slice(0, 120);
}

/** About 230 words a minute, at least 1. */
export function readingMinutes(blocks: ArticleBlock[]): number {
  const words = blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
  return Math.max(1, Math.round(words / 230));
}
