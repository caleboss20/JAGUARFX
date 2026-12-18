/**
 * The phones and laptops that get Hunt alerts by push, and what was sent.
 *
 * Pure (tested), shared by the browser (push-alerts.tsx saves a device) and
 * the server (server-hunt.ts reads them and sends).
 *
 * Both lists live in your cloud rows (`user_data`) under keys that do NOT
 * start with "jaguar". Cloud sync (cloud-sync.ts) only copies "jaguar" keys,
 * so these never enter a browser's saved data and adding a phone never
 * reloads your laptop's tab. Row-level security still lets only you read or
 * change them.
 *
 * SECURITY: you can write anything into your own rows, so the server treats
 * these lists as untrusted. A device is kept only if its address is https on
 * a known push service (pushHostAllowed): the server will never be made to
 * call another address (server-side request forgery). Sizes are capped.
 */

/** Your devices that get alerts. */
export const PUSH_DEVICES_KEY = "server:push-devices";
/** Alerts already sent (setup + candle), so a moment is never sent twice. */
export const PUSH_SENT_KEY = "server:hunt-sent";
/** Indicator alerts already sent (alert + candle), the same idea. */
export const INDICATOR_SENT_KEY = "server:indicator-sent";

/** Devices kept per account (newest first). */
export const MAX_DEVICES = 5;
/** Sent alerts remembered (newest first): far more than can fire in a few candles. */
export const MAX_SENT = 200;
/** Longest push address accepted (real ones are well under 600 characters). */
const MAX_ENDPOINT = 1024;

/**
 * Push services browsers use: Google (Chrome, Android, Edge on Android),
 * Mozilla (Firefox), Microsoft (Edge on Windows), Apple (Safari).
 * Exact names, or any name under the domains marked with a leading dot.
 */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
  ".push.apple.com",
  ".notify.windows.com",
] as const;

/** A browser's push subscription (the parts the server needs). */
export type PushDevice = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  /** When it was added (ms). */
  added: number;
  /** "Android phone", "Windows laptop": to tell them apart in the list. */
  label: string;
};

/** Base64url text, as browsers give the two keys. */
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
/** The device's public key is 65 bytes (87 characters); its secret is 16 bytes (22). */
const P256DH_LEN = [86, 88] as const;
const AUTH_LEN = [21, 24] as const;
const MAX_LABEL = 40;

/** Is this push address on a known push service, over https, with nothing odd in it? */
export function pushHostAllowed(endpoint: string): boolean {
  if (typeof endpoint !== "string" || endpoint.length > MAX_ENDPOINT) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.some((h) =>
    h.startsWith(".") ? host.endsWith(h) && host.length > h.length : host === h,
  );
}

const within = (s: string, [min, max]: readonly [number, number]) =>
  s.length >= min && s.length <= max;

/** One saved device, or null if anything about it is wrong. */
export function parseDevice(raw: unknown): PushDevice | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const keys = d.keys as Record<string, unknown> | undefined;
  const endpoint = d.endpoint;
  const p256dh = keys?.p256dh;
  const auth = keys?.auth;
  if (typeof endpoint !== "string" || !pushHostAllowed(endpoint)) return null;
  if (typeof p256dh !== "string" || !B64URL.test(p256dh) || !within(p256dh, P256DH_LEN))
    return null;
  if (typeof auth !== "string" || !B64URL.test(auth) || !within(auth, AUTH_LEN)) return null;
  const added = typeof d.added === "number" && Number.isFinite(d.added) ? d.added : 0;
  const label =
    typeof d.label === "string" ? d.label.replace(/[^\w ()./-]/g, "").slice(0, MAX_LABEL) : "";
  return { endpoint, keys: { p256dh, auth }, added, label: label || "A device" };
}

/** The saved list, keeping only devices that pass every check (at most MAX_DEVICES). */
export function parseDevices(value: string | null | undefined): PushDevice[] {
  if (!value) return [];
  let list: unknown;
  try {
    list = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: PushDevice[] = [];
  for (const raw of list.slice(0, MAX_DEVICES * 2)) {
    const d = parseDevice(raw);
    if (d && !out.some((x) => x.endpoint === d.endpoint)) out.push(d);
    if (out.length === MAX_DEVICES) break;
  }
  return out;
}

/** Adds (or refreshes) a device, newest first; the oldest drops off past MAX_DEVICES. */
export function addDevice(list: PushDevice[], device: PushDevice): PushDevice[] {
  return [device, ...list.filter((d) => d.endpoint !== device.endpoint)].slice(0, MAX_DEVICES);
}

export function removeDevice(list: PushDevice[], endpoint: string): PushDevice[] {
  return list.filter((d) => d.endpoint !== endpoint);
}

/** The sent list: plain short strings only. */
export function parseSent(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const list: unknown = JSON.parse(value);
    return Array.isArray(list)
      ? list.filter((x): x is string => typeof x === "string" && x.length <= 200).slice(0, MAX_SENT)
      : [];
  } catch {
    return [];
  }
}

/** Remembers newly sent moments, newest first. */
export function addSent(sent: string[], keys: string[]): string[] {
  return [...keys, ...sent.filter((k) => !keys.includes(k))].slice(0, MAX_SENT);
}

/** "Android phone", "Windows laptop": a plain label from the browser's description. */
export function deviceLabel(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  const kind = /android|iphone|ipad|mobile/.test(ua) ? "phone" : "computer";
  const os = ua.includes("android")
    ? "Android"
    : /iphone|ipad/.test(ua)
      ? "iPhone"
      : ua.includes("windows")
        ? "Windows"
        : ua.includes("mac os")
          ? "Mac"
          : ua.includes("linux")
            ? "Linux"
            : "";
  return os ? `${os} ${kind}` : kind === "phone" ? "Phone" : "Computer";
}
