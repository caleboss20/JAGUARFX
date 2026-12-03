/**
 * GET /api/news/article?u=<story link>: the story's text for Jaguar's reader
 * (see features/news/article-source.ts). 404 when it can't be read here; the
 * reader then shows the summary and a link to the original.
 */
import { getArticle } from "@/features/news/article-source";

export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("u") ?? "";
  const article = await getArticle(url);
  if (!article) return Response.json({ error: "Story can't be read here" }, { status: 404 });
  return Response.json(article, { headers: { "Cache-Control": "public, max-age=3600" } });
}
