/**
 * When is something on the server worth waking the founder for? The pure part
 * of Jaguar's security alerts (the sender is security-events.ts).
 *
 * Every security event is logged. A few kinds also send a push alert to the
 * founder's own devices, but only when they pile up (one blocked request is
 * normal; forty in ten minutes is someone trying), and at most once per
 * cooldown per kind, so an attack can't flood the founder's phone.
 *
 * Kinds:
 *   rate-limit    one address went over a route's limit (flooding, scraping)
 *   watch-secret  someone called the minute watcher with a wrong secret
 *                 (Supabase never does: it holds the real one)
 *   csp           the browser blocked something on a Jaguar page (a possible
 *                 injected script; browser extensions cause some noise)
 *   verify-mismatch  a trader's saved record didn't match market prices
 *                 (logged only: it's their own paper data, not an attack)
 *   watch-oversize  a saved account holds more open trades than anyone could
 *                 (WATCH_ITEM_LIMIT): edited by hand; the watcher skips it
 * Pure and tested (security-alerts.test.ts).
 */

export type SecurityEventKind =
  "rate-limit" | "watch-secret" | "csp" | "verify-mismatch" | "watch-oversize";

type Rule = {
  /** Events of this kind within `windowMs` before an alert (0 = never alert, log only). */
  threshold: number;
  windowMs: number;
  /** After an alert, the next one for this kind waits at least this long. */
  cooldownMs: number;
  /** What the founder reads on the phone. */
  title: string;
  advice: string;
};

const MIN = 60_000;

export const ALERT_RULES: Record<SecurityEventKind, Rule> = {
  "rate-limit": {
    threshold: 40,
    windowMs: 10 * MIN,
    cooldownMs: 60 * MIN,
    title: "Jaguar: someone is flooding a route",
    advice:
      "Check Vercel's logs for [security] rate-limit; if it keeps on, block the address in Vercel's Firewall.",
  },
  "watch-secret": {
    threshold: 3,
    windowMs: 10 * MIN,
    cooldownMs: 60 * MIN,
    title: "Jaguar: someone is probing the minute watcher",
    advice:
      "Wrong secrets on /api/watch. Nothing was done for them; check Vercel's logs for [security] watch-secret.",
  },
  csp: {
    threshold: 10,
    windowMs: 10 * MIN,
    cooldownMs: 6 * 60 * MIN,
    title: "Jaguar: pages blocked unexpected code",
    advice:
      "The security rules stopped something on Jaguar's pages. Check Vercel's logs for [security] csp.",
  },
  "verify-mismatch": {
    threshold: 0,
    windowMs: 10 * MIN,
    cooldownMs: 60 * MIN,
    title: "",
    advice: "",
  },
  "watch-oversize": {
    threshold: 1,
    windowMs: 60 * MIN,
    cooldownMs: 6 * 60 * MIN,
    title: "Jaguar: an account was edited to slow the minute watcher",
    advice:
      "A saved account holds more open trades than any trader could; the watcher skips it. Check Vercel's logs for [security] watch-oversize.",
  },
};

export type AlertMemory = {
  /** Times (ms) of recent events, per kind. */
  seen: Partial<Record<SecurityEventKind, number[]>>;
  /** When each kind last sent an alert (ms). */
  alertedAt: Partial<Record<SecurityEventKind, number>>;
};

export const emptyMemory = (): AlertMemory => ({ seen: {}, alertedAt: {} });

/** Most events remembered per kind (only the window matters). */
const MAX_SEEN = 500;

/**
 * Record one event and say whether to alert now. Returns the new memory and,
 * when it's time, how many events piled up in the window.
 */
export function recordEvent(
  memory: AlertMemory,
  kind: SecurityEventKind,
  now: number,
): { memory: AlertMemory; alert?: { count: number } } {
  const rule = ALERT_RULES[kind];
  const recent = [...(memory.seen[kind] ?? []).filter((t) => now - t < rule.windowMs), now].slice(
    -MAX_SEEN,
  );
  const next: AlertMemory = {
    seen: { ...memory.seen, [kind]: recent },
    alertedAt: memory.alertedAt,
  };
  const last = memory.alertedAt[kind];
  const cooled = last === undefined || now - last >= rule.cooldownMs;
  if (rule.threshold > 0 && recent.length >= rule.threshold && cooled)
    return {
      memory: { ...next, alertedAt: { ...memory.alertedAt, [kind]: now } },
      alert: { count: recent.length },
    };
  return { memory: next };
}

/** The words on the founder's phone. */
export function alertText(kind: SecurityEventKind, count: number, windowMs: number) {
  const rule = ALERT_RULES[kind];
  return {
    title: rule.title,
    body: `${count} times in the last ${Math.round(windowMs / MIN)} minutes. ${rule.advice}`,
  };
}

/**
 * Browser extensions inject their own code, which the policy also blocks:
 * those reports are noise, not an attack on Jaguar.
 */
export function cspNoise(blockedUri: string, sourceFile: string): boolean {
  const ext = /^(chrome|moz|safari|ms-browser)-extension:/i;
  return ext.test(blockedUri) || ext.test(sourceFile);
}
