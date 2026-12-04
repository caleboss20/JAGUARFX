/**
 * Exchange rates per 1 US dollar, for showing your own currency next to
 * dollars. From open.er-api.com (free, no key; covers African, Asian and
 * Latin American currencies). Fetched by our server and cached, so nothing
 * about the trader is ever sent anywhere.
 */
import { cacheLife } from "next/cache";
import { pickRates } from "./currency";

const URL_RATES = "https://open.er-api.com/v6/latest/USD";

async function cachedRates(): Promise<{ rates: Record<string, number>; at: number }> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 6 * 3600, expire: 3 * 86_400 });
  const res = await fetch(URL_RATES, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`rates ${res.status}`);
  const rates = pickRates(await res.json());
  if (!Object.keys(rates).length) throw new Error("no rates");
  return { rates, at: Date.now() };
}

/** null when the rates can't be reached right now. */
export async function getRates() {
  try {
    return await cachedRates();
  } catch (error) {
    console.error(`[fx] ${String(error)}`);
    return null;
  }
}
