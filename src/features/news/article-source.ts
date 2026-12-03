/**
 * Server only: download a news story and pull out its text for the in-app
 * reader, with Mozilla Readability (Firefox's Reader View engine) on a
 * lightweight DOM (linkedom). Each story is cached for a few hours, so every
 * reader shares one download.
 */
import "server-only";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { cacheLife } from "next/cache";
import { cleanBlocks, isNewsUrl, readingMinutes, type Article, type ArticleBlock } from "./article";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
};

const KINDS: Record<string, ArticleBlock["kind"]> = {
  P: "p",
  H2: "h",
  H3: "h",
  H4: "h",
  LI: "li",
  BLOCKQUOTE: "quote",
};

/** Throws when the story can't be read (so the failure isn't cached). */
async function cachedArticle(url: string): Promise<Article> {
  "use cache";
  cacheLife({ stale: 3_600, revalidate: 6 * 3_600, expire: 86_400 });
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const { document } = parseHTML(await res.text());
  const parsed = new Readability(document as unknown as Document).parse();
  if (!parsed?.content) throw new Error("no story found on the page");

  const { document: body } = parseHTML(
    `<!doctype html><html><body>${parsed.content}</body></html>`,
  );
  const blocks: ArticleBlock[] = [];
  for (const el of body.querySelectorAll("p, h2, h3, h4, li, blockquote")) {
    // A paragraph inside a quote or list item is read with its parent.
    if (el.parentElement?.closest("blockquote, li")) continue;
    blocks.push({ kind: KINDS[el.tagName] ?? "p", text: el.textContent ?? "" });
  }
  const title = parsed.title?.trim() ?? "";
  const clean = cleanBlocks(blocks, title);
  if (clean.filter((b) => b.kind === "p").length < 2) throw new Error("story too short");
  return {
    url,
    title,
    byline: parsed.byline?.trim() || undefined,
    blocks: clean,
    minutes: readingMinutes(clean),
  };
}

/** null when the story can't be read here (blocked, paywalled, not a news site). */
export async function getArticle(url: string): Promise<Article | null> {
  if (!isNewsUrl(url)) return null;
  try {
    return await cachedArticle(url);
  } catch (error) {
    console.error(`[news] article: ${String(error)}`);
    return null;
  }
}
