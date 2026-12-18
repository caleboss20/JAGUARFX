/**
 * Indicator alerts on the server: the minute watcher's third job (see
 * /api/watch), after trades and Hunt. For everyone with phone alerts on:
 *   1. find the charts of their alerts where a candle has just closed,
 *   2. fetch each chart once, whoever needs it,
 *   3. check the rules (indicator-alerts.ts, the same as the open tab),
 *   4. send what rang to their devices, once.
 *
 * With a tab open, the tab marks the alert as rung; with none open, the
 * server does, so a "ring once" alert never rings twice.
 *
 * SECURITY: everything read comes from people's own rows, so it's untrusted:
 * parseAlerts keeps only known markets, timeframes and rules, devices pass
 * pushHostAllowed, sizes are capped, and one person's damaged data only skips
 * that person. The database functions (indicator_fetch, indicator_save)
 * answer only to the watcher's secret and reach only these items.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Bar } from "@/features/hunt/hunt";
import { chartAllowed, justClosed, latestBars } from "@/features/hunt/server-bars";
import {
  addSent,
  INDICATOR_SENT_KEY,
  parseDevices,
  parseSent,
  PUSH_DEVICES_KEY,
} from "@/features/push/push-devices";
import { sendAlert, vapidKeys } from "@/features/push/send-push";
import { tabIsWatching } from "@/features/trade/server-watch";
import {
  ALERT_BARS,
  chartOf,
  INDICATOR_ALERTS_KEY,
  indicatorAlertHref,
  markRung,
  parseAlerts,
  ringKey,
  ringsOn,
  ringWords,
} from "./indicator-alerts";

const HEARTBEAT_KEY = "jaguar-heartbeat";
/** Charts fetched per minute, at most (each is one small request). */
const MAX_CHARTS = 120;
/** Alerts sent to one person in one minute, at most. */
const MAX_ALERTS_PER_PERSON = 5;

type Row = { user_id: string; key: string; value: string; updated_at: string };

export type IndicatorRunResult = { people: number; charts: number; alerts: number };

/** One minute of indicator alerts for everyone with phone alerts on. Never throws. */
export async function indicatorAlertsOnServer(
  sb: SupabaseClient,
  secret: string,
  now: number,
  /** Stop starting new work after this time (ms), to stay inside the function's time limit. */
  deadline: number,
): Promise<IndicatorRunResult> {
  const result: IndicatorRunResult = { people: 0, charts: 0, alerts: 0 };
  if (!vapidKeys() || Date.now() > deadline) return result;
  const { data, error } = await sb.rpc("indicator_fetch", { secret });
  if (error || !Array.isArray(data)) return result;

  const people = new Map<string, Map<string, Row>>();
  for (const r of data as Row[]) {
    const rows = people.get(r.user_id) ?? new Map<string, Row>();
    rows.set(r.key, r);
    people.set(r.user_id, rows);
  }

  const jobs = [...people].flatMap(([id, rows]) => {
    const devices = parseDevices(rows.get(PUSH_DEVICES_KEY)?.value);
    const all = parseAlerts(rows.get(INDICATOR_ALERTS_KEY)?.value);
    // Alerts that already rang stay in: the tab may have rung on this very
    // candle, and the phone is still owed it (ringsOn decides).
    const due = all.filter(
      (a) => chartAllowed(a.symbol, a.interval) && justClosed(a.interval, now),
    );
    return devices.length && due.length ? [{ id, rows, devices, all, due }] : [];
  });
  result.people = jobs.length;

  const wanted = [...new Set(jobs.flatMap((j) => j.due.map(chartOf)))].slice(0, MAX_CHARTS);
  const bars = new Map<string, Bar[]>();
  await Promise.all(
    wanted.map(async (chart) => {
      const [symbol, interval] = chart.split("|");
      try {
        bars.set(chart, await latestBars(symbol, interval, ALERT_BARS, now));
      } catch (e) {
        console.error(`[indicator] candles ${chart}:`, e instanceof Error ? e.message : e);
      }
    }),
  );
  result.charts = bars.size;

  /** Guarded save: only if the item is unchanged since it was read. */
  const save = async (uid: string, rows: Map<string, Row>, k: string, value: unknown) => {
    const { data: ok, error: failed } = await sb.rpc("indicator_save", {
      secret,
      uid,
      k,
      v: JSON.stringify(value),
      expected: rows.get(k)?.updated_at ?? null,
    });
    return !failed && ok === true;
  };

  for (const job of jobs) {
    if (Date.now() > deadline) break;
    try {
      const sent = parseSent(job.rows.get(INDICATOR_SENT_KEY)?.value);
      const rung = job.due
        .flatMap((alert) => {
          const chartBars = bars.get(chartOf(alert));
          if (!chartBars?.length) return [];
          const candle = ringsOn(alert, chartBars, now, true);
          if (candle === null || sent.includes(ringKey(alert.id, candle))) return [];
          return [{ alert, candle, close: chartBars.at(-1)!.c }];
        })
        .slice(0, MAX_ALERTS_PER_PERSON);
      if (!rung.length) continue;

      // Remember first, then send: a failed save means no alert rather than two.
      const keys = rung.map((r) => ringKey(r.alert.id, r.candle));
      if (!(await save(job.id, job.rows, INDICATOR_SENT_KEY, addSent(sent, keys)))) continue;

      if (!tabIsWatching(job.rows.get(HEARTBEAT_KEY)?.updated_at, now)) {
        const marks = rung.map((r) => ({ id: r.alert.id, candle: r.candle }));
        await save(job.id, job.rows, INDICATOR_ALERTS_KEY, markRung(job.all, marks));
      }

      const gone = new Set<string>();
      for (const { alert, candle, close } of rung) {
        const push = {
          ...ringWords(alert, close),
          url: indicatorAlertHref(alert),
          tag: ringKey(alert.id, candle),
        };
        const results = await Promise.all(job.devices.map((d) => sendAlert(d, push)));
        results.forEach((r, i) => {
          if (r === "sent") result.alerts++;
          if (r === "gone") gone.add(job.devices[i].endpoint);
        });
      }
      if (gone.size) {
        const left = job.devices.filter((d) => !gone.has(d.endpoint));
        await save(job.id, job.rows, PUSH_DEVICES_KEY, left);
      }
    } catch (e) {
      console.error("[indicator] person skipped:", e instanceof Error ? e.message : e);
    }
  }
  return result;
}
