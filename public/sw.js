/**
 * Jaguar's service worker: shows Hunt alerts pushed by the server
 * (src/features/hunt/server-hunt.ts) on a phone or laptop with no Jaguar tab
 * open, and opens the match when you tap one.
 *
 * Registered only when you turn alerts on (src/features/push/push-client.ts).
 * It does nothing else: no caching, no network requests, so it can never
 * serve an old page.
 *
 * SECURITY: an alert only ever opens a page on this site. Its text is shown
 * as plain text (notifications never run HTML) and is cut to a short length.
 */

const TITLE_MAX = 80;
const BODY_MAX = 300;
const TAG_MAX = 120;
const FALLBACK_PAGE = "/hunt";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

/** Only a path on this site ("/hunt?..."): "//x.com" and "/\x.com" would be another site. */
function safePath(url) {
  return typeof url === "string" && /^\/(?![/\\])/.test(url) && !/[\u0000-\u001f]/.test(url)
    ? url
    : FALLBACK_PAGE;
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const tag = text(data.tag, TAG_MAX);
  event.waitUntil(
    self.registration.showNotification(text(data.title, TITLE_MAX) || "Jaguar", {
      body: text(data.body, BODY_MAX),
      // The same moment never shows twice.
      ...(tag ? { tag } : {}),
      data: { url: safePath(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    safePath(event.notification.data && event.notification.data.url),
    self.location.origin,
  );
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of open) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        if ("navigate" in client) await client.navigate(url.href).catch(() => {});
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow(url.href);
    })(),
  );
});
