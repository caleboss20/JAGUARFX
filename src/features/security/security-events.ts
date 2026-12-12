/**
 * Report a security event from the server: log it, and alert the founder's
 * devices when security-alerts.ts says it has piled up.
 *
 *   Log    one line per event, starting "[security]", in Vercel's logs
 *          (Vercel > the project > Logs, search "[security]"). The caller's
 *          address is shortened (last part hidden) and no request body, token
 *          or user data is ever logged.
 *   Alert  a Web Push to the devices in SECURITY_ALERT_DEVICES (a JSON list
 *          of push subscriptions the founder copies from /settings/owner-alerts
 *          into Vercel). Not set = log only.
 *
 * Memory is per server instance (Vercel runs several), so a spread-out attack
 * may alert later than the threshold says; the log always has every event.
 */
import "server-only";
import { parseDevices } from "@/features/push/push-devices";
import { sendAlert } from "@/features/push/send-push";
import { callerOf, tooMany } from "@/lib/rate-limit";
import {
  ALERT_RULES,
  alertText,
  emptyMemory,
  recordEvent,
  type SecurityEventKind,
} from "./security-alerts";

let memory = emptyMemory();

/** "203.0.113.x": enough to spot a pattern, not enough to identify a person. */
export function shortAddress(address: string): string {
  if (address.includes(".")) return address.split(".").slice(0, 3).join(".") + ".x";
  if (address.includes(":")) return address.split(":").slice(0, 3).join(":") + ":x";
  return "unknown";
}

export async function securityEvent(
  kind: SecurityEventKind,
  detail: { route?: string; address?: string; note?: string } = {},
): Promise<void> {
  const now = Date.now();
  console.warn(
    "[security]",
    JSON.stringify({
      kind,
      route: detail.route,
      from: detail.address ? shortAddress(detail.address) : undefined,
      // Notes are short descriptions we write, cut short anyway.
      note: detail.note?.slice(0, 200),
      at: new Date(now).toISOString(),
    }),
  );
  const r = recordEvent(memory, kind, now);
  memory = r.memory;
  if (!r.alert) return;
  const devices = parseDevices(process.env.SECURITY_ALERT_DEVICES);
  if (!devices.length) return;
  const text = alertText(kind, r.alert.count, ALERT_RULES[kind].windowMs);
  await Promise.all(
    devices.map((d) =>
      sendAlert(d, { ...text, url: "/settings/owner-alerts", tag: `security-${kind}` }),
    ),
  );
}

/**
 * For a route: is this caller over its limit? If so, the event is reported and
 * the 429 answer is returned; otherwise null and the route carries on.
 */
export function overLimit(
  request: Request,
  allow: (who: string) => boolean,
  route: string,
  retryAfterSec: number,
): Response | null {
  const who = callerOf(request);
  if (allow(who)) return null;
  void securityEvent("rate-limit", { route, address: who });
  return tooMany(retryAfterSec);
}
