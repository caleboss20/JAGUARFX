/**
 * POST /api/verify: the referee (features/security/trade-referee.ts) checks a
 * signed-in trader's saved paper account against real market prices.
 *
 * The account is read from the CLOUD copy, with the trader's own sign-in
 * token, so row-level security decides what can be read: nobody can ask
 * about another person's account, and the server holds no special key. The
 * browser only says which of its accounts to check.
 *
 * Request: Authorization: Bearer <access token>, body { "key": "jaguar-paper-v1" | "jaguar-paper-v1:<id>" }
 * Answer:  the referee's report (no prices or personal data beyond the
 *          trader's own trade IDs and markets).
 *
 * Cost guard: the last MAX_TRADES trades only, one minute of prices per
 * entry and exit, and a few checks an hour per address. A record that
 * doesn't add up is logged as a security event (verify-mismatch), never
 * shown to anyone else.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getForexCandles } from "@/features/market/forex-feed";
import { BINANCE_REST_URL, isForex, marketInfo } from "@/features/market/symbols";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { stateFee } from "@/features/trade/server-watch";
import {
  readAccountForReferee,
  refereeReport,
  type MinuteRange,
} from "@/features/security/trade-referee";
import { overLimit, securityEvent } from "@/features/security/security-events";
import { createRateLimit } from "@/lib/rate-limit";

/** Each check fetches up to 2 × MAX_TRADES minutes of prices: a few an hour is plenty. */
const allow = createRateLimit(6, 60 * 60_000);
/** How many of the newest trades get their prices checked. */
const MAX_TRADES = 20;
const MIN = 60_000;
/** Account keys the engine writes (paper-engine.ts keyFor). */
const ACCOUNT_KEY = /^jaguar-paper-v1(:[A-Za-z0-9_-]{1,64})?$/;
/** Give up on a slow price provider after this long. */
const PRICE_TIMEOUT_MS = 8_000;

/** The real high and low of the minute holding `at`, or undefined when no prices are kept that far back. */
async function minuteRange(symbol: string, at: number): Promise<MinuteRange | undefined> {
  const start = Math.floor(at / MIN) * MIN;
  try {
    const rows: (string | number)[][] = isForex(symbol)
      ? await getForexCandles(symbol, "1m", { limit: 2, from: start, to: start + MIN })
      : await fetch(
          `${BINANCE_REST_URL}/klines?${new URLSearchParams({
            symbol,
            interval: "1m",
            limit: "1",
            startTime: String(start),
          })}`,
          { cache: "no-store", signal: AbortSignal.timeout(PRICE_TIMEOUT_MS) },
        ).then((r) => (r.ok ? r.json() : []));
    const row = Array.isArray(rows) ? rows.find((r) => Number(r[0]) === start) : undefined;
    if (!row) return undefined;
    const high = Number(row[2]);
    const low = Number(row[3]);
    return Number.isFinite(high) && Number.isFinite(low) ? { high, low } : undefined;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  const limited = overLimit(request, allow, "verify", 3600);
  if (limited) return limited;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = request.headers.get("authorization") ?? "";
  if (!url || !anon || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))
    return Response.json({ error: "Sign in to check your record." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  if (!ACCOUNT_KEY.test(key)) return Response.json({ error: "Unknown account." }, { status: 400 });

  const sb = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: auth } },
  });
  const { data: who } = await sb.auth.getUser(auth.slice("Bearer ".length));
  if (!who.user) return Response.json({ error: "Sign in to check your record." }, { status: 401 });
  // Row-level security: this only ever finds the signed-in trader's own row.
  const { data: row } = await sb
    .from("user_data")
    .select("value")
    .eq("key", key)
    .eq("user_id", who.user.id)
    .maybeSingle();
  if (!row?.value)
    return Response.json(
      { error: "This account isn't in your cloud save yet. Wait a minute and try again." },
      { status: 404 },
    );

  const state = readAccountForReferee(row.value);
  if (!state)
    return Response.json({ error: "This account's saved data can't be read." }, { status: 422 });
  // Only Jaguar's own markets are checked (a symbol is outside text: it's matched, never used as given).
  const trades: ClosedTrade[] = state.closed
    .filter((t) => !t.imported && marketInfo(t.symbol))
    .slice(0, MAX_TRADES);
  const minutes = new Map<string, { entry?: MinuteRange; exit?: MinuteRange }>();
  await Promise.all(
    trades.map(async (t) => {
      const [entry, exit] = await Promise.all([
        minuteRange(t.symbol, t.openedAt),
        minuteRange(t.symbol, t.closedAt),
      ]);
      minutes.set(t.id, { entry, exit });
    }),
  );
  const report = refereeReport(state, trades, minutes, (p) =>
    stateFee(state, p.symbol, p.startSize ?? p.size, p.entry),
  );
  if (!report.clean)
    await securityEvent("verify-mismatch", {
      route: "verify",
      note: `account ${key.slice(0, 40)}`,
    });
  return Response.json({ report, checkedAt: Date.now() });
}
