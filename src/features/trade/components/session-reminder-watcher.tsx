"use client";
/**
 * Shows "London opens in 10 minutes" on whichever page you're on (the logic
 * is in session-reminders.ts; the settings in the bell menu). Checks twice a
 * minute; each session reminds you at most once a day.
 */
import { useEffect } from "react";
import { notify } from "../paper-engine";
import { parseStored } from "@/lib/stored";
import {
  markTold,
  readSessionReminders,
  sessionReminderDue,
  SESSION_REMINDERS_PREF,
  SESSION_TOLD_PREF,
} from "../session-reminders";

/** How often to look (ms): often enough to remind on time, rarely enough to cost nothing. */
const CHECK_MS = 30_000;

export function SessionReminderWatcher() {
  useEffect(() => {
    const check = () => {
      try {
        const settings = readSessionReminders(localStorage.getItem(SESSION_REMINDERS_PREF) ?? "");
        const told = parseStored<Record<string, string>>(
          localStorage.getItem(SESSION_TOLD_PREF),
          {},
        );
        const due = sessionReminderDue(settings, Date.now(), told);
        if (!due) return;
        localStorage.setItem(
          SESSION_TOLD_PREF,
          JSON.stringify(markTold(told, due.session, due.opensAt)),
        );
        notify({
          tone: "neutral",
          title: `${due.session} opens in ${due.minutes} minute${due.minutes === 1 ? "" : "s"}`,
          detail:
            "Prices often move fast at the open. Check your plan before you trade it. (Change these reminders in the bell menu.)",
        });
      } catch {
        // Storage blocked: no reminders this visit.
      }
    };
    check();
    const id = window.setInterval(check, CHECK_MS);
    return () => window.clearInterval(id);
  }, []);
  return null;
}
