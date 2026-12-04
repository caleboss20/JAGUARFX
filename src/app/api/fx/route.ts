/** GET /api/fx: US dollar exchange rates for "your own currency" (see features/currency). */
import { getRates } from "@/features/currency/fx-feed";

export async function GET() {
  const data = await getRates();
  if (!data) return Response.json({ error: "Exchange rates unavailable" }, { status: 503 });
  return Response.json(data);
}
