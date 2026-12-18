/**
 * Whose practice data is in this browser.
 *
 * Until cloud save, trades, journal, plans and notes live in this browser's
 * storage. Without this, every account logged in here would see the same
 * data. So each account gets its own drawer:
 *
 *   log out          your data is put away; the guest starts clean
 *   another account  its own data comes back, or a fresh start
 *   log back in      your data comes back exactly as you left it
 *   first log in     what you practised as a guest becomes your account's
 *                    (nothing is lost by signing up)
 *
 * Device settings (theme, sidebar, cached prices) stay put for everyone.
 * Pure over a Storage, tested in data-owner.test.ts.
 */

export const OWNER_KEY = "jaguar-data-owner";
export const VAULT_PREFIX = "jaguar-vault:";
export const GUEST = "guest";

/** Kept for whoever uses this device. */
const DEVICE_KEYS = new Set([
  "jaguar-theme",
  "jaguar-sidebar",
  "jaguar-sidebar-before-hide",
  // Which sides of the student's page are hidden: it suits this screen, not every one.
  "jaguar-class-list-hidden",
  "jaguar-class-coming-hidden",
  "jaguar-candle-cache",
  "jaguar-chart-engine",
  "jaguar-fx-rates",
  // The last helper rates for cross pairs (live-store.ts): a price, not your data.
  "jaguar-fx-last",
  "jaguar-login-fails",
  // Class links and codes: the cloud only ever gets their hashes (classes/shared/server/invites.ts).
  "jaguar-class-invites",
  // Which class trades this device already sent (classes/student/trade-report.ts). Sending again is harmless.
  "jaguar-class-sent",
  OWNER_KEY,
]);

export function isDataKey(key: string): boolean {
  return key.startsWith("jaguar") && !key.startsWith(VAULT_PREFIX) && !DEVICE_KEYS.has(key);
}

/** Has someone logged in on this browser before? (Their data is put away, or still here.) */
export function hadAccount(storage: Storage): boolean {
  if ((storage.getItem(OWNER_KEY) ?? GUEST) !== GUEST) return true;
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(VAULT_PREFIX) && k !== VAULT_PREFIX + GUEST) return true;
  }
  return false;
}

export type SwitchResult = "same" | "adopted" | "switched";

/** Make `to` (an account id, or GUEST) the owner of the data in `storage`. */
export function switchDataOwner(storage: Storage, to: string): SwitchResult {
  const owner = storage.getItem(OWNER_KEY) ?? GUEST;
  if (owner === to) return "same";

  // First log in for this account on this browser: guest practice becomes theirs.
  if (owner === GUEST && to !== GUEST && storage.getItem(VAULT_PREFIX + to) === null) {
    storage.setItem(OWNER_KEY, to);
    return "adopted";
  }

  // Put the current owner's data away...
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && isDataKey(k)) keys.push(k);
  }
  const box: Record<string, string> = {};
  for (const k of keys) box[k] = storage.getItem(k) ?? "";
  for (const k of keys) storage.removeItem(k);
  if (keys.length) {
    try {
      storage.setItem(VAULT_PREFIX + owner, JSON.stringify(box));
    } catch (e) {
      // No room to put it away: leave everything as it was rather than lose it.
      for (const k of keys) storage.setItem(k, box[k]);
      throw e;
    }
  }

  // ...and bring the new owner's back (or nothing: a fresh start).
  const saved = storage.getItem(VAULT_PREFIX + to);
  if (saved) {
    try {
      const back = JSON.parse(saved) as Record<string, string>;
      for (const [k, v] of Object.entries(back)) storage.setItem(k, v);
    } catch {
      // A damaged drawer: start fresh rather than crash.
    }
    storage.removeItem(VAULT_PREFIX + to);
  }
  if (to === GUEST) storage.removeItem(OWNER_KEY);
  else storage.setItem(OWNER_KEY, to);
  return "switched";
}
