/**
 * Security headers sent with every page (next.config.ts). They tell the
 * browser what a Jaguar page may load and do, so a bug that lets someone's
 * text become code still can't load an outside script, send your data to
 * another site, or put Jaguar inside their page to trick your clicks.
 *
 * The content security policy lists every place the app talks to, and
 * nothing else:
 *   - Supabase (accounts and cloud save), from NEXT_PUBLIC_SUPABASE_URL
 *   - Binance's public market data (REST and WebSocket) for crypto
 *   - Kraken's WebSocket for four forex pairs
 *   (forex fallbacks, news and push go through our own /api routes)
 *
 * Scripts: 'unsafe-inline' is needed because Next.js puts the page's data in
 * small inline scripts and the theme script runs before first paint. The
 * strict alternative (a fresh nonce per request) would make every page render
 * on the server, against the cached pages this app is built on. Even so,
 * scripts from any other site are blocked, and so are plugins, framing,
 * <base> tricks and forms that post elsewhere. Pictures may come from any
 * https site (news pictures, profile pictures). Tested in
 * security-headers.test.ts; a broken policy shows as errors in `npm run smoke`.
 */

/** Where browsers send a report when the policy blocks something (app/api/security/csp-report). */
export const CSP_REPORT_PATH = "/api/security/csp-report";

/** Places in the browser that open live connections or fetch data. */
const MARKET_DATA = [
  "https://data-api.binance.vision",
  "wss://data-stream.binance.vision",
  "wss://ws.kraken.com",
];

/** The Supabase project's https and wss origins, or nothing when it isn't set. */
function supabaseOrigins(url: string | undefined): string[] {
  if (!url) return [];
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return [];
    return [u.origin, `wss://${u.host}`];
  } catch {
    return [];
  }
}

export function contentSecurityPolicy(opts: { supabaseUrl?: string; dev?: boolean }): string {
  const connect = ["'self'", ...supabaseOrigins(opts.supabaseUrl), ...MARKET_DATA];
  // Next's development server needs eval (fast refresh) and its own websocket.
  if (opts.dev) connect.push("ws://localhost:*", "ws://127.0.0.1:*");
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", ...(opts.dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https:"]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", connect],
    ["media-src", ["'self'", "blob:", "data:"]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["frame-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  const parts = directives.map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!opts.dev) parts.push("upgrade-insecure-requests");
  // Blocked code is reported to our own route, which logs it and can alert the founder.
  parts.push(`report-uri ${CSP_REPORT_PATH}`);
  return parts.join("; ");
}

/** Every header for pages and routes (the service worker adds its own stricter policy). */
export function securityHeaders(opts: { supabaseUrl?: string; dev?: boolean }) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(opts) },
    // Never shown inside another site's frame (clickjacking); older browsers read this one.
    { key: "X-Frame-Options", value: "DENY" },
    // A file is what its type says, never guessed into a script.
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Other sites see only that you came from Jaguar, not which page.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Always https, for two years, subdomains too.
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    // Powerful features Jaguar doesn't use stay off; the microphone is for voice notes.
    {
      key: "Permissions-Policy",
      value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
    },
  ];
}
