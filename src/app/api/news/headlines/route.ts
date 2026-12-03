/**
 * GET /api/news/headlines: the latest crypto and forex headlines, newest first.
 * Cached on the server for 5 minutes; an empty list if the feeds are down.
 */
import { getHeadlines } from "@/features/news/news-sources";

export async function GET() {
  return Response.json(await getHeadlines());
}
