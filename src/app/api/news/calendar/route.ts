/**
 * GET /api/news/calendar: this week's economic calendar (see features/news).
 * Cached on the server for 15 minutes; an empty list if the feed is down.
 */
import { getCalendar } from "@/features/news/news-sources";

export async function GET() {
  return Response.json(await getCalendar());
}
