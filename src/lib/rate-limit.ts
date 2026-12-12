/**
 * A small rate limit for our API routes: at most `limit` requests per
 * `windowMs` from one address. Keeps one person from flooding the newsletter
 * with sign-ups or using our routes to burn through a price provider's limits.
 *
 * Kept in the server's memory, so each Vercel instance counts on its own: a
 * cheap first guard, not a wall. For a hard limit, add a rule in Vercel's
 * Firewall (docs/SECURITY.md). Pure apart from the shared map; tested in
 * rate-limit.test.ts.
 */

type Bucket = { count: number; resetAt: number };

/** Most addresses remembered before old ones are swept, so memory can't grow forever. */
const MAX_TRACKED = 10_000;

export function createRateLimit(limit: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();
  return function allow(who: string, now = Date.now()): boolean {
    if (buckets.size > MAX_TRACKED)
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    const b = buckets.get(who);
    if (!b || b.resetAt <= now) {
      buckets.set(who, { count: 1, resetAt: now + windowMs });
      return true;
    }
    b.count++;
    return b.count <= limit;
  };
}

/**
 * The caller's address. On Vercel, x-forwarded-for is set by Vercel itself and
 * its first entry is the visitor. Anywhere else it's only a hint.
 */
export function callerOf(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

/** The answer when someone goes over the limit. */
export function tooMany(retryAfterSec: number): Response {
  return Response.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}
