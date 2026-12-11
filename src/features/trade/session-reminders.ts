/**
 * Session reminders: "London opens in 10 minutes". Markets move most when a
 * session opens, so a heads-up helps you be ready (or stay away, if that's
 * your plan). Times come from the plan's SESSION_HOURS (UTC); weekends are
 * skipped, when forex is closed.
 *
 * Pure (session-reminders.test.ts). The watcher that shows them is
 * components/session-reminder-watcher.tsx; the settings live in the bell menu.
 */
import { SESSION_HOURS, type SessionName } from "@/features/plan/plan-rules";
import { parseStored } from "@/lib/stored";

export type SessionReminderSettings = {
  /** Sessions to be reminded about (empty = off). */
  sessions: SessionName[];
  /** How long before the open. */
  minutes: number;
};

export const SESSION_REMINDERS_PREF = "jaguar-session-reminders";
/** The day (UTC, "2026-12-11") each session last reminded you. */
export const SESSION_TOLD_PREF = "jaguar-session-told";
export const DEFAULT_SESSION_REMINDERS: SessionReminderSettings = {
  sessions: ["London", "New York"],
  minutes: 10,
};
/** The choices offered for "minutes before". */
export const REMINDER_MINUTES = [5, 10, 15, 30, 60];

/** Saved settings, or the defaults when nothing (or something odd) is saved. */
export function readSessionReminders(raw: string): SessionReminderSettings {
  const v = parseStored<Partial<SessionReminderSettings>>(raw, {});
  return {
    sessions: Array.isArray(v.sessions)
      ? v.sessions.filter((x): x is SessionName => x in SESSION_HOURS)
      : DEFAULT_SESSION_REMINDERS.sessions,
    minutes: REMINDER_MINUTES.includes(v.minutes as number)
      ? (v.minutes as number)
      : DEFAULT_SESSION_REMINDERS.minutes,
  };
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const dayKeyUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The next time this session opens, at or after `now` (ms, UTC). */
export function nextOpen(session: SessionName, now: number): number {
  const startOfDay = Math.floor(now / DAY) * DAY;
  const today = startOfDay + SESSION_HOURS[session][0] * 60 * MIN;
  return today >= now ? today : today + DAY;
}

/** Saturday and Sunday (UTC): forex is closed, so no reminders. */
const weekend = (ms: number) => [0, 6].includes(new Date(ms).getUTCDay());

/**
 * The session to remind you about now, or null: one you chose opens within
 * your minutes, on a weekday, and it hasn't reminded you today.
 */
export function sessionReminderDue(
  settings: SessionReminderSettings,
  now: number,
  told: Partial<Record<SessionName, string>>,
): { session: SessionName; opensAt: number; minutes: number } | null {
  for (const session of settings.sessions) {
    if (!(session in SESSION_HOURS)) continue;
    const opensAt = nextOpen(session, now);
    const left = opensAt - now;
    if (left > settings.minutes * MIN || weekend(opensAt)) continue;
    if (told[session] === dayKeyUtc(opensAt)) continue;
    return { session, opensAt, minutes: Math.max(1, Math.ceil(left / MIN)) };
  }
  return null;
}

/** Remember that a session's reminder for that day has been shown. */
export function markTold(
  told: Partial<Record<SessionName, string>>,
  session: SessionName,
  opensAt: number,
): Partial<Record<SessionName, string>> {
  return { ...told, [session]: dayKeyUtc(opensAt) };
}
