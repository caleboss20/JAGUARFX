/**
 * GET /api/news/calendar (see features/news/news-sources.ts). Served from the
 * server's cache; 503 when the feed can't be reached (the page keeps what it
 * already shows and tries again later).
 */
import { getCalendar } from "@/features/news/news-sources";

export async function GET() {
  const data = await getCalendar();
  if (!data) return Response.json({ error: "News feed unavailable" }, { status: 503 });
  return Response.json(data);
}
