/**
 * GET /api/news/image?u=<picture url>: passes a news story's picture through
 * our server. Some sites (Cointelegraph) tell browsers not to show their
 * pictures on other websites, so those showed as empty boxes. Only pictures
 * from the news sites we read are allowed, and browsers keep them for a day.
 */
import { createRateLimit } from "@/lib/rate-limit";
import { overLimit } from "@/features/security/security-events";
const HOSTS = [
  "ctmedia.io",
  "cointelegraph.com",
  "decrypt.co",
  "fxsstatic.com",
  "fxstreet.com",
  "cnbcfm.com",
  "mktw.net",
];

/** Picture types passed through (no SVG: it can hold a script). */
const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
/** News pictures are small; anything bigger isn't one (5 MB). */
const MAX_PICTURE_BYTES = 5_000_000;

/** The News page shows a few dozen pictures; 300 a minute from one address is plenty. */
const allow = createRateLimit(300, 60_000);

export async function GET(request: Request) {
  const limited = overLimit(request, allow, "news/image", 60);
  if (limited) return limited;
  const raw = new URL(request.url).searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return new Response("Bad picture link", { status: 400 });
  }
  const allowed = HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  if (url.protocol !== "https:" || !allowed)
    return new Response("Not a news picture", { status: 400 });

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) JaguarNews/1.0" },
      signal: AbortSignal.timeout(12_000),
      // A redirect could lead anywhere: only the news site's own picture is passed on.
      redirect: "error",
    });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    // Plain pictures only. SVG can carry a script, and this answer comes from
    // Jaguar's own address, so it is never passed through.
    if (!res.ok || !PICTURE_TYPES.includes(type)) return new Response(null, { status: 502 });
    const size = Number(res.headers.get("content-length") ?? 0);
    if (size > MAX_PICTURE_BYTES) return new Response(null, { status: 502 });
    return new Response(res.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable",
        // The browser must treat it as a picture and nothing else.
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return new Response(null, { status: 504 });
  }
}
