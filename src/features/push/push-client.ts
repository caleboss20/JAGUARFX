"use client";
/**
 * Turning Hunt's push alerts on and off in this browser (phone or laptop).
 *
 *   on   asks your permission, starts the service worker (public/sw.js),
 *        subscribes with Jaguar's public key, and adds this device to your
 *        list in your account (push-devices.ts)
 *   off  unsubscribes and removes it from the list
 *
 * The list is written straight to your own cloud row (row-level security:
 * only you), not through cloud sync, because phones don't run the platform.
 * The server checks every device again before sending (push-devices.ts).
 */
import { supabase } from "@/lib/supabase";
import {
  addDevice,
  deviceLabel,
  parseDevice,
  parseDevices,
  PUSH_DEVICES_KEY,
  removeDevice,
  type PushDevice,
} from "./push-devices";

/** Jaguar's public push key (public by design; the private one stays on the server). */
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const SW_URL = "/sw.js";
/** Phone screens: the same width the platform layout switches at (Tailwind md). */
export const PHONE_QUERY = "(max-width: 767px)";

export type PushState = "unsupported" | "blocked" | "off" | "on";

/** Can this browser get push alerts at all (and is push set up on this site)? */
export function pushSupported(): boolean {
  return (
    !!PUBLIC_KEY &&
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** Base64url text to bytes (the form subscribe() wants the key in). */
function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function subscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Your device list as saved in your account. */
async function readDevices(): Promise<PushDevice[]> {
  const sb = supabase();
  if (!sb) throw new Error("Not signed in");
  const { data, error } = await sb
    .from("user_data")
    .select("value")
    .eq("key", PUSH_DEVICES_KEY)
    .maybeSingle();
  if (error) throw error;
  return parseDevices((data as { value: string } | null)?.value);
}

async function writeDevices(change: (list: PushDevice[]) => PushDevice[]) {
  const sb = supabase();
  if (!sb) throw new Error("Not signed in");
  const next = change(await readDevices());
  const { error } = await sb
    .from("user_data")
    .upsert({ key: PUSH_DEVICES_KEY, value: JSON.stringify(next) });
  if (error) throw error;
}

/** Is this browser on your list right now? */
export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  const sub = await subscription();
  if (!sub) return "off";
  const list = await readDevices().catch(() => null);
  return list?.some((d) => d.endpoint === sub.endpoint) ? "on" : "off";
}

/** Turns alerts on here. Must be called from a tap (browsers ask permission only then). */
export async function turnOnPush(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(PUBLIC_KEY),
    }));
  const device = parseDevice({
    ...sub.toJSON(),
    added: Date.now(),
    label: deviceLabel(navigator.userAgent),
  });
  // A push service the server doesn't know: it would refuse to send there.
  if (!device) {
    await sub.unsubscribe().catch(() => {});
    return "unsupported";
  }
  await writeDevices((list) => addDevice(list, device));
  return "on";
}

/** Turns alerts off here. */
export async function turnOffPush(): Promise<PushState> {
  const sub = await subscription();
  if (sub) {
    await writeDevices((list) => removeDevice(list, sub.endpoint)).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return "off";
}

/**
 * Before signing out: this browser stops getting your alerts, so the next
 * person who signs in here never sees them. Best effort, never throws.
 */
export async function forgetThisDevice(): Promise<void> {
  try {
    if (pushSupported() && (await subscription())) await turnOffPush();
  } catch {
    // Offline: the server drops the device once its address stops working.
  }
}

/** Shows a sample alert right here, so you can see what one looks like. */
export async function showSampleAlert(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  await reg?.showNotification("There's prey out there", {
    body: "This is how Hunt alerts look. When one comes, open Jaguar on your laptop to trade it.",
    tag: "jaguar-sample",
    data: { url: "/hunt" },
  });
}

/**
 * This device's push address, as a one-item list for SECURITY_ALERT_DEVICES
 * (security alerts for Jaguar's owner, features/security/security-events.ts).
 * Turns phone alerts on first if needed; null when this device can't get them.
 */
export async function ownerAlertDevice(): Promise<string | null> {
  if ((await turnOnPush()) !== "on") return null;
  const sub = await subscription();
  if (!sub) return null;
  const device = parseDevice({
    ...sub.toJSON(),
    added: Date.now(),
    label: deviceLabel(navigator.userAgent),
  });
  return device ? JSON.stringify([device]) : null;
}
