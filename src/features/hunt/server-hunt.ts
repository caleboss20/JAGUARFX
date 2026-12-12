/**
 * Hunt on the server: the minute watcher's second job (see /api/watch).
 *
 * For everyone who turned on push alerts (push-devices.ts), each minute:
 *   1. find the charts of their Hunt setups where a candle has just closed,
 *   2. fetch each chart's candles once, whoever needs them,
 *   3. run the same look as the open tab (hunt-scan.ts),
 *   4. send a new, worth-it match to their phone, once.
 *
 * While a tab is open (its heartbeat is fresh) the tab keeps Hunt's list of
 * matches, so the server only sends the phone alert and writes nothing the
 * tab would have to reload for. With no tab open, the server also saves the
 * matches and the shadow trades' results, so Hunt's page has them later.
 *
 * Everything read here came from people's own rows, so it's treated as
 * untrusted: markets must be on Jaguar's fixed list (no other address is
 * ever fetched), devices pass pushHostAllowed, and one person's damaged data
 * only skips that person.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getForexCandles } from "@/features/market/forex-feed";
import {
  BINANCE_REST_URL,
  bucketStart,
  intervalSpec,
  isForex,
  marketInfo,
} from "@/features/market/symbols";
import { tabIsWatching } from "@/features/trade/server-watch";
import {
  addSent,
  parseDevices,
  parseSent,
  PUSH_DEVICES_KEY,
  PUSH_SENT_KEY,
  removeDevice,
  type PushDevice,
} from "@/features/push/push-devices";
import { sendAlert, vapidKeys } from "@/features/push/send-push";
import type { Bar, HuntMatch, HuntSetup } from "./hunt";
import { huntPrefsFrom } from "./hunt-prefs";
import {
  alertWords,
  applyOutcomes,
  closedBarsFrom,
  HUNT_BARS,
  isSavedMatch,
  isSavedSetup,
  matchHref,
  mergeMatches,
  momentKey,
  parseSavedList,
  scanChart,
  watchable,
  type HigherTrend,
  type ShadowResult,
} from "./hunt-scan";
import { higherTimeframe, trendOf } from "./timeframes";

const SETUPS_KEY = "jaguar-hunt-setups";
const MATCHES_KEY = "jaguar-hunt-matches";
const ON_KEY = "jaguar-hunt-on";
const HEARTBEAT_KEY = "jaguar-heartbeat";

/**
 * A chart is looked at when its candle closed this recently. The watcher runs
 * every minute, so a candle is seen once or twice; "one per moment" and the
 * sent list stop a second alert.
 */
const JUST_CLOSED_MS = 2 * 60_000;
/** Setups read per person (far more than anyone keeps). */
const MAX_SETUPS = 300;
/** Matches read per person (Hunt keeps KEEP_MATCHES; more means damaged data). */
const MAX_MATCHES_READ = 1000;
/** Charts fetched per minute, at most (each is one small request). */
const MAX_CHARTS = 120;
/** Alerts sent to one person in one minute, at most. */
const MAX_ALERTS_PER_PERSON = 5;

type Row = { user_id: string; key: string; value: string; updated_at: string };
type Person = { id: string; rows: Map<string, Row> };

/** Latest candles of a chart: Binance for crypto, our forex feed for forex. */
async function latestBars(symbol: string, interval: string, now: number): Promise<Bar[]> {
  const spec = intervalSpec(interval);
  if (!spec) return [];
  const rows: (string | number)[][] = isForex(symbol)
    ? await getForexCandles(symbol, spec.api, { limit: HUNT_BARS })
    : await fetch(
        `${BINANCE_REST_URL}/klines?${new URLSearchParams({
          symbol,
          interval: spec.api,
          limit: String(HUNT_BARS),
        })}`,
        { cache: "no-store", signal: AbortSignal.timeout(8_000) },
      ).then((r) => {
        if (!r.ok) throw new Error(`Binance ${r.status}`);
        return r.json();
      });
  return closedBarsFrom(rows, spec.ms, now);
}

/** Only markets on Jaguar's own list, on timeframes Hunt watches: nothing else is fetched. */
const chartAllowed = (symbol: string, interval: string) =>
  !!marketInfo(symbol) && watchable(interval);

/** Did this chart's candle close within the last JUST_CLOSED_MS? */
function justClosed(interval: string, now: number): boolean {
  const ms = intervalSpec(interval)?.ms;
  return !!ms && now - bucketStart(now, ms) < JUST_CLOSED_MS;
}

export type HuntRunResult = { people: number; charts: number; alerts: number; saved: number };

/**
 * One minute of Hunt for everyone with push alerts on. Never throws: a
 * failure here must not stop the trade watcher that runs before it.
 */
export async function huntOnServer(
  sb: SupabaseClient,
  secret: string,
  now: number,
  /** Stop starting new work after this time (ms), to stay inside the function's time limit. */
  deadline: number,
): Promise<HuntRunResult> {
  const result: HuntRunResult = { people: 0, charts: 0, alerts: 0, saved: 0 };
  if (!vapidKeys()) return result; // push isn't set up on this server
  const { data, error } = await sb.rpc("hunt_fetch", { secret });
  if (error || !Array.isArray(data)) return result;

  const people = new Map<string, Person>();
  for (const r of data as Row[]) {
    const p = people.get(r.user_id) ?? { id: r.user_id, rows: new Map() };
    p.rows.set(r.key, r);
    people.set(r.user_id, p);
  }

  // What each person needs, and the charts to fetch (once each).
  const jobs = [...people.values()].flatMap((p) => {
    const v = (k: string) => p.rows.get(k)?.value;
    if (v(ON_KEY) === "false") return [];
    const devices = parseDevices(v(PUSH_DEVICES_KEY));
    const setups = parseSavedList<HuntSetup>(v(SETUPS_KEY), isSavedSetup, MAX_SETUPS).filter(
      (s) => !s.archivedAt && chartAllowed(s.symbol, s.interval),
    );
    if (!devices.length || !setups.length) return [];
    const charts = [
      ...new Set(
        setups.filter((s) => justClosed(s.interval, now)).map((s) => `${s.symbol}|${s.interval}`),
      ),
    ];
    if (!charts.length) return [];
    return [
      {
        person: p,
        devices,
        setups,
        charts,
        matches: parseSavedList<HuntMatch>(v(MATCHES_KEY), isSavedMatch, MAX_MATCHES_READ),
        sent: parseSent(v(PUSH_SENT_KEY)),
        prefs: huntPrefsFrom((k) => v(k)),
        tabOpen: tabIsWatching(p.rows.get(HEARTBEAT_KEY)?.updated_at, now),
      },
    ];
  });
  result.people = jobs.length;

  const wanted = [...new Set(jobs.flatMap((j) => j.charts))].slice(0, MAX_CHARTS);
  const bars = new Map<string, Bar[]>();
  await Promise.all(
    wanted.map(async (chart) => {
      const [symbol, interval] = chart.split("|");
      try {
        bars.set(chart, await latestBars(symbol, interval, now));
      } catch (e) {
        console.error(`[hunt] candles ${chart}:`, e instanceof Error ? e.message : e);
      }
    }),
  );
  result.charts = bars.size;

  // The bigger timeframe's trend: fetched only when a setup matches, once per chart.
  const trends = new Map<string, Promise<HigherTrend>>();
  const higherTrend = (symbol: string, interval: string): Promise<HigherTrend> => {
    const higher = higherTimeframe(interval);
    const spec = higher ? intervalSpec(higher) : null;
    if (!higher || !spec) return Promise.resolve(undefined);
    const key = `${symbol}|${higher}`;
    let known = trends.get(key);
    if (!known) {
      // A failed read stays unknown: an unknown trend never blocks an alert.
      known = latestBars(symbol, higher, now)
        .then((b) => {
          const trend = trendOf(b);
          return trend ? { label: spec.label, trend } : undefined;
        })
        .catch(() => undefined);
      trends.set(key, known);
    }
    return known;
  };

  for (const job of jobs) {
    if (Date.now() > deadline) break;
    try {
      const { person } = job;
      let matches = job.matches;
      const outcomes: ShadowResult[] = [];
      const fresh: HuntMatch[] = [];
      for (const chart of job.charts) {
        const chartBars = bars.get(chart);
        if (!chartBars?.length) continue;
        const [symbol, interval] = chart.split("|");
        const look = await scanChart({
          setups: job.setups,
          matches,
          symbol,
          interval,
          bars: chartBars,
          prefs: job.prefs,
          higherTrend: () => higherTrend(symbol, interval),
          now,
          newId: () => `hm-${now.toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
        });
        outcomes.push(...look.outcomes);
        const merged = mergeMatches(look.found, applyOutcomes(matches, look.outcomes), job.setups);
        matches = merged.matches;
        fresh.push(...merged.fresh);
      }

      // No tab open: the server keeps Hunt's list (a tab keeps its own, see the top).
      if (!job.tabOpen && (fresh.length || outcomes.length)) {
        const row = person.rows.get(MATCHES_KEY);
        const ok = await save(sb, secret, person.id, MATCHES_KEY, JSON.stringify(matches), row);
        if (!ok) continue; // changed meanwhile: look again next minute
        result.saved++;
      }

      const toSend = fresh
        .filter((m) => !m.quiet && !job.sent.includes(momentKey(m)))
        .slice(0, MAX_ALERTS_PER_PERSON);
      if (!toSend.length) continue;
      // Remember first, then send: a failed save means no alert rather than two.
      const sent = addSent(job.sent, toSend.map(momentKey));
      const sentOk = await save(
        sb,
        secret,
        person.id,
        PUSH_SENT_KEY,
        JSON.stringify(sent),
        person.rows.get(PUSH_SENT_KEY),
      );
      if (!sentOk) continue;

      const gone = new Set<string>();
      for (const match of toSend) {
        const setup = job.setups.find((s) => s.id === match.setupId);
        if (!setup) continue;
        const words = alertWords(setup, "Open Jaguar on your laptop to trade it.");
        // The setup and candle too: with a tab open, the tab's own copy of this
        // match has another id, and the phone finds it by these instead.
        const url = `${matchHref(match)}&setup=${encodeURIComponent(match.setupId)}&at=${match.time}`;
        const alert = { ...words, url, tag: momentKey(match) };
        const results = await Promise.all(job.devices.map((d) => sendAlert(d, alert)));
        results.forEach((r, i) => {
          if (r === "sent") result.alerts++;
          if (r === "gone") gone.add(job.devices[i].endpoint);
        });
      }
      if (gone.size) await dropDevices(sb, secret, person, job.devices, gone);
    } catch (e) {
      console.error("[hunt] person skipped:", e instanceof Error ? e.message : e);
    }
  }
  return result;
}

/** Guarded save: only if the item is unchanged since it was read. */
async function save(
  sb: SupabaseClient,
  secret: string,
  uid: string,
  k: string,
  v: string,
  readRow: Row | undefined,
): Promise<boolean> {
  const { data, error } = await sb.rpc("hunt_save", {
    secret,
    uid,
    k,
    v,
    expected: readRow?.updated_at ?? null,
  });
  return !error && data === true;
}

/** Removes devices whose push address no longer exists. */
async function dropDevices(
  sb: SupabaseClient,
  secret: string,
  person: Person,
  devices: PushDevice[],
  gone: Set<string>,
) {
  let left = devices;
  for (const endpoint of gone) left = removeDevice(left, endpoint);
  await save(
    sb,
    secret,
    person.id,
    PUSH_DEVICES_KEY,
    JSON.stringify(left),
    person.rows.get(PUSH_DEVICES_KEY),
  );
}
