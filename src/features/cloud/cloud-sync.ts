"use client";
/**
 * Cloud save: keeps this browser's Jaguar data and your account in step.
 *
 *   pull       when Jaguar opens, when you come back to the tab or window,
 *              when you click or tap in it (at most every few seconds), and
 *              every few seconds while it's in view: anything newer in your account
 *              (another device, or the minute watcher closing a trade while
 *              you were away) comes into this browser. Trading accounts are
 *              taken in live (live-keys.ts); anything else reloads the page
 *   push       every few seconds: what changed here goes up to your account
 *   heartbeat  once a minute while Jaguar runs: "this tab is watching", so the
 *              server watcher leaves your trades to the tab (no double closes)
 *
 * Works item by item (the same items the browser keeps, see data-owner.ts).
 * A small fingerprint of each item's last synced value tells "changed here"
 * from "changed in the cloud". When both changed, your work here wins, except
 * a trading account: there the cloud wins, because the server watcher may
 * have closed a trade at its stop or target.
 *
 * Before an item goes up, its cloud copy is checked: if another device changed
 * it since this browser last synced (two devices open at once), that version
 * is never silently overwritten. It is kept as a copy (CONFLICT_PREFIX), and
 * for a trading account the push waits and the cloud's version comes in.
 *
 * Push and pull take turns (one queue). Running together, they overwrote each
 * other's fingerprints, and a pull then took this browser's own copy from a
 * few seconds ago for news from elsewhere: it wrote it back over what you had
 * just typed and reloaded the page (replays jumped back to now, notes went
 * back to the start).
 *
 * Guests: nothing is sent anywhere. Logged in: only you can read your rows.
 */
import { parseStored } from "@/lib/stored";
import { supabase } from "@/lib/supabase";
import { isDataKey, OWNER_KEY } from "@/features/auth/data-owner";
import { applyLive } from "./live-keys";

const BASE_KEY = "jaguar-sync-base"; // fingerprints of what was last synced
const PULLED_KEY = "jaguar-sync-pulled"; // newest cloud change already pulled
const RELOADED_KEY = "jaguar-sync-reloaded"; // (sessionStorage) avoid reload loops
const NOT_SYNCED = new Set([BASE_KEY, PULLED_KEY]);
/**
 * The other device's version of an item, kept when both changed it at once
 * (one copy per item, the latest). A Jaguar key, so it is synced and goes
 * into the backup file: two devices' work is never lost, only set aside.
 */
export const CONFLICT_PREFIX = "jaguar-sync-conflict:";
export const HEARTBEAT_KEY = "jaguar-heartbeat";

const PUSH_MS = 4000;
const HEARTBEAT_MS = 60_000;
/**
 * While the tab is in view, look for changes made elsewhere this often. With
 * two devices open side by side, a pull only on opening meant an edit on one
 * (a take profit moved) never showed on the other. One small query (only rows
 * newer than the last pull); none while the tab is hidden.
 */
const LIVE_PULL_MS = 10_000;
/**
 * A click, a tap or coming back to the window also checks at once (you just
 * picked this device up), but not more often than this: a burst of clicks
 * sends one query, not one each.
 */
export const TOUCH_PULL_GAP_MS = 3000;

/** Should a click or focus check now? Pure (tested). */
export function touchPullDue(now: number, lastPullAt: number): boolean {
  return now - lastPullAt >= TOUCH_PULL_GAP_MS;
}

/** A quick fingerprint (FNV-1a), enough to notice a change. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(36)}.${s.length}`;
}

export function syncable(key: string) {
  return isDataKey(key) && !NOT_SYNCED.has(key);
}

function readBase(): Record<string, string> {
  try {
    return parseStored<Record<string, string>>(localStorage.getItem(BASE_KEY), {});
  } catch {
    return {};
  }
}
function writeBase(b: Record<string, string>) {
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify(b));
  } catch {}
}

/** Trading accounts: the server watcher may change these (stops and targets). */
export const isAccountKey = (key: string) => key.startsWith("jaguar-paper-v1");

/**
 * What a pull should do with one cloud item. Pure (tested).
 *   "keep"  the cloud only has what this browser last synced (or the same
 *           value): any newer change here goes up on the next push
 *   "take"  the cloud changed (another device, or the watcher): bring it in.
 * Both changed: your work here wins (it goes up next), except a trading
 * account, where the watcher's closes must win.
 */
export function pullDecision(
  local: string | null,
  cloud: string,
  baseFp: string | undefined,
  key = "",
): "take" | "keep" {
  if (local === cloud) return "keep";
  if (baseFp !== undefined && fingerprint(cloud) === baseFp) return "keep";
  const changedHere = local !== null && baseFp !== undefined && fingerprint(local) !== baseFp;
  if (changedHere && !isAccountKey(key)) return "keep";
  return "take";
}

/**
 * What a push should do with one changed item, given its cloud copy now. Pure (tested).
 *   "push"       nobody else changed it since the last sync: send this browser's value
 *   "keep-copy"  another device changed it too: keep theirs as a copy, then send ours
 *   "wait"       a trading account changed elsewhere (the watcher, another device):
 *                don't overwrite it; keep ours as a copy and pull theirs in
 */
export function pushDecision(
  local: string,
  cloud: string | null,
  baseFp: string | undefined,
  key = "",
): "push" | "keep-copy" | "wait" {
  if (cloud === null || cloud === local) return "push";
  // Never seen here before (first sync on this device): the pull decides first.
  if (baseFp === undefined || fingerprint(cloud) === baseFp) return "push";
  if (key.startsWith(CONFLICT_PREFIX)) return "push"; // copies don't get copies
  return isAccountKey(key) ? "wait" : "keep-copy";
}

/** Set aside one version of an item, so it can be found in a backup. */
function keepCopy(key: string, value: string) {
  try {
    localStorage.setItem(
      CONFLICT_PREFIX + key,
      JSON.stringify({ savedAt: new Date().toISOString(), value }),
    );
  } catch {
    // No room: the push still waits or goes, as decided; nothing else is touched.
  }
}

/** One at a time: push and pull never run together (see the top of this file). */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

let running: string | null = null;
let pushing = false;
let stopFns: (() => void)[] = [];
let pullPromise: Promise<boolean> | null = null;
let lastPullAt = 0;

/** Who this browser's data belongs to right now (must match the account). */
const owner = () => {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
};

/**
 * Bring newer cloud items into this browser. Resolves true when something
 * changed: screens that take it live (live-keys.ts) update at once; if any
 * item has no such screen, the page reloads so every screen shows it.
 */
export function pullNow(): Promise<boolean> {
  if (!running || owner() !== running) return Promise.resolve(false);
  lastPullAt = Date.now();
  pullPromise ??= inTurn(async () => {
    const sb = supabase();
    if (!sb || !running) return false;
    const since = localStorage.getItem(PULLED_KEY);
    let q = sb.from("user_data").select("key,value,updated_at").neq("key", HEARTBEAT_KEY);
    if (since) q = q.gt("updated_at", since);
    const { data, error } = await q.order("updated_at", { ascending: true });
    if (error || !data) return false;
    const base = readBase();
    const taken: string[] = [];
    let newest = since;
    for (const row of data as { key: string; value: string; updated_at: string }[]) {
      if (!syncable(row.key)) continue;
      const local = localStorage.getItem(row.key);
      const decision = pullDecision(local, row.value, base[row.key], row.key);
      if (decision === "take") {
        try {
          localStorage.setItem(row.key, row.value);
          taken.push(row.key);
        } catch {
          continue; // no room: keep what's here, try again later
        }
        base[row.key] = fingerprint(row.value);
      } else if (local === row.value) base[row.key] = fingerprint(row.value);
      if (!newest || row.updated_at > newest) newest = row.updated_at;
    }
    writeBase(base);
    if (newest) localStorage.setItem(PULLED_KEY, newest);
    const changed = taken.length > 0;
    if (changed && !applyLive(taken)) reloadWhenFree();
    return changed;
  }).finally(() => {
    pullPromise = null;
  });
  return pullPromise;
}

/** Reload, but never under someone typing: wait until they leave the text box. */
function reloadWhenFree() {
  const typing = () => {
    const el = document.activeElement as HTMLElement | null;
    return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  };
  if (!typing()) return reloadOnce();
  const later = () => {
    if (typing()) return;
    document.removeEventListener("focusout", soon);
    reloadOnce();
  };
  const soon = () => window.setTimeout(later, 300);
  document.addEventListener("focusout", soon);
}

function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
    if (Date.now() - last < 10_000) return; // just reloaded: don't loop
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {}
  window.location.reload();
}

/** Send what changed in this browser since the last sync. */
export function pushNow() {
  if (pushing) return Promise.resolve();
  pushing = true;
  return inTurn(pushTurn).finally(() => {
    pushing = false;
  });
}

async function pushTurn() {
  const sb = supabase();
  if (!sb || !running || owner() !== running) return;
  const base = readBase();
  const seen = new Set<string>();
  let pullAfter = false;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i) ?? "");
  for (const key of keys) {
    if (!key || !syncable(key)) continue;
    seen.add(key);
    const value = localStorage.getItem(key);
    if (value === null) continue;
    const fp = fingerprint(value);
    if (base[key] === fp) continue;
    // Changed here: check nobody else changed the cloud copy since our last sync.
    if (base[key] !== undefined) {
      const { data: row, error: readError } = await sb
        .from("user_data")
        .select("value")
        .eq("key", key)
        .maybeSingle();
      if (readError) continue; // can't check: try again next time, never overwrite blind
      const cloud = (row as { value: string } | null)?.value ?? null;
      const decision = pushDecision(value, cloud, base[key], key);
      if (decision !== "push") keepCopy(key, decision === "wait" ? value : cloud!);
      if (decision === "wait") {
        pullAfter = true;
        continue;
      }
    }
    const { error } = await sb.from("user_data").upsert({ key, value });
    if (!error) base[key] = fp;
  }
  // Removed here: remove from the account too.
  for (const key of Object.keys(base)) {
    if (seen.has(key)) continue;
    const { error } = await sb.from("user_data").delete().eq("key", key);
    if (!error) delete base[key];
  }
  writeBase(base);
  // A trading account changed elsewhere: bring that version in (the cloud wins there).
  if (pullAfter) void pullNow();
}

async function heartbeat() {
  if (!running || owner() !== running) return;
  await supabase()
    ?.from("user_data")
    .upsert({ key: HEARTBEAT_KEY, value: String(Date.now()) });
}

/** Start syncing for this account (call again with null to stop). */
export function runCloudSync(accountId: string | null) {
  if (running === accountId) return;
  stopFns.forEach((f) => f());
  stopFns = [];
  running = accountId;
  if (!accountId) return;

  void pullNow().then((reloading) => {
    if (reloading || running !== accountId) return;
    void heartbeat();
    void pushNow();
  });
  const push = window.setInterval(() => void pushNow(), PUSH_MS);
  const beat = window.setInterval(() => void heartbeat(), HEARTBEAT_MS);
  const live = window.setInterval(() => {
    if (document.visibilityState === "visible") void pullNow();
  }, LIVE_PULL_MS);
  const onVisible = () => {
    if (document.visibilityState === "visible") {
      void pullNow();
      void heartbeat();
    } else void pushNow();
  };
  const onLeave = () => void pushNow();
  const onTouch = () => {
    if (touchPullDue(Date.now(), lastPullAt)) void pullNow();
  };
  // Capture: a click that a screen stops from bubbling still counts.
  window.addEventListener("pointerdown", onTouch, { capture: true, passive: true });
  window.addEventListener("focus", onTouch);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pagehide", onLeave);
  stopFns.push(() => {
    window.clearInterval(push);
    window.clearInterval(beat);
    window.clearInterval(live);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("pagehide", onLeave);
    window.removeEventListener("pointerdown", onTouch, { capture: true });
    window.removeEventListener("focus", onTouch);
  });
}
