/**
 * GET /api/news/image?u=<picture url>: passes a news story's picture through
 * our server. Some sites (Cointelegraph) tell browsers not to show their
 * pictures on other websites, so those showed as empty boxes. Only pictures
 * from the news sites we read are allowed, and browsers keep them for a day.
 */
const HOSTS = [
  "ctmedia.io",
  "cointelegraph.com",
  "decrypt.co",
  "fxsstatic.com",
  "fxstreet.com",
  "cnbcfm.com",
  "mktw.net",
];

export async function GET(request: Request) {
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
    });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return new Response(null, { status: 502 });
    return new Response(res.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable",
      },
    });
  } catch {
    return new Response(null, { status: 504 });
  }
}
