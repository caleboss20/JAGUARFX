/**
 * Sends one push alert to one device (the server side of Hunt's phone alerts).
 *
 * Web Push: the alert is encrypted for that one browser (its p256dh / auth
 * keys), so the push service (Google, Mozilla, Apple, Microsoft) carries it
 * without being able to read it. Jaguar signs each request with its VAPID
 * key, so a push service only accepts alerts for this device from Jaguar.
 *
 * SECURITY
 *   - The private VAPID key comes only from the server's environment
 *     (VAPID_PRIVATE_KEY), never from code or the browser.
 *   - The device address is checked again here (pushHostAllowed), right
 *     before the request, whatever the caller did: no other host is called.
 *   - A short timeout, no redirects (the library makes one plain request).
 */
import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { pushHostAllowed, type PushDevice } from "./push-devices";

/** How long a push service keeps trying to deliver: an alert older than this is stale. */
const ALERT_TTL_S = 15 * 60;
/** Give up on a slow push service after this long. */
const PUSH_TIMEOUT_MS = 8_000;
/** Who sends (push services may contact this address); the deployed site, never a person's email. */
const DEFAULT_SUBJECT = "https://jaguarfx.vercel.app";
/** The largest alert we send (push services accept about 4 KB). */
const MAX_PAYLOAD = 3_000;

/** What the phone shows; the service worker (public/sw.js) reads it. */
export type PushAlert = { title: string; body: string; url: string; tag: string };

export type PushResult = "sent" | "gone" | "failed";

/** The keys, or null when push isn't set up on this server (then nothing is sent). */
export function vapidKeys() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  const subject = process.env.VAPID_SUBJECT ?? DEFAULT_SUBJECT;
  return { publicKey, privateKey, subject };
}

/** "gone": the device unsubscribed or the address expired, so it should be removed. */
export async function sendAlert(device: PushDevice, alert: PushAlert): Promise<PushResult> {
  const keys = vapidKeys();
  if (!keys || !pushHostAllowed(device.endpoint)) return "failed";
  const payload = JSON.stringify(alert);
  if (payload.length > MAX_PAYLOAD) return "failed";
  try {
    await sendNotification({ endpoint: device.endpoint, keys: device.keys }, payload, {
      vapidDetails: keys,
      TTL: ALERT_TTL_S,
      urgency: "high",
      timeout: PUSH_TIMEOUT_MS,
    });
    return "sent";
  } catch (e) {
    // 404 / 410: this subscription no longer exists.
    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return "gone";
    // Only the status or message: never the device's address or keys.
    console.error(
      "[push] send failed:",
      e instanceof WebPushError ? e.statusCode : e instanceof Error ? e.message : "unknown",
    );
    return "failed";
  }
}
