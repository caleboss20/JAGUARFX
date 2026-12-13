/**
 * Backup and restore: all your Jaguar data in one file you keep yourself.
 *
 * Your trades, journal, notes, drawings and plans live in this browser (and,
 * signed in, in your account). A file on your own computer is the strongest
 * guard against losing them, and it lets you take your data with you.
 *
 *   makeBackup     every item that is your data (the same items cloud save
 *                  copies: isDataKey), as one JSON file
 *   readBackup     checks a file before anything is written: Jaguar's format,
 *                  a known version, sane sizes, only Jaguar's own item names.
 *                  A file from anywhere else is outside data: never trusted
 *   restoreBackup  writes the backup's items. Items the backup doesn't have are
 *                  kept (a restore never deletes anything). If the browser runs
 *                  out of space halfway, everything written is put back as it
 *                  was, so you never end up with half a restore.
 *
 * Pure (storage is passed in), tested in backup.test.ts. The Settings card is
 * components/backup-card.tsx.
 */
import { isDataKey } from "@/features/auth/data-owner";

export const BACKUP_FORMAT = "jaguar-backup";
export const BACKUP_VERSION = 1;

/** Items that only describe the sync itself (cloud-sync.ts), never your data. */
const NOT_BACKED_UP = new Set(["jaguar-sync-base", "jaguar-sync-pulled", "jaguar-heartbeat"]);

/** Jaguar's item names: letters, digits and - _ : . only, never too long. */
const ITEM_NAME = /^jaguar[A-Za-z0-9_:.-]{0,120}$/;

/** Largest file we read (browsers keep 5 to 10 MB per site, so a real backup is smaller). */
export const MAX_BACKUP_CHARS = 20_000_000;
/** Most items in one backup (a real one has a few dozen). */
export const MAX_ITEMS = 2_000;

export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  /** When it was made (ms). */
  createdAt: number;
  /** Item name -> saved text, exactly as the browser keeps it. */
  data: Record<string, string>;
};

/** Is this item part of a backup? */
export function backedUp(key: string): boolean {
  return ITEM_NAME.test(key) && isDataKey(key) && !NOT_BACKED_UP.has(key);
}

/** The minimal storage this module needs (localStorage in the app, a Map in tests). */
export type ItemStore = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function makeBackup(store: ItemStore, now: number): Backup {
  const data: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !backedUp(key)) continue;
    const value = store.getItem(key);
    if (value !== null) data[key] = value;
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now, data };
}

/** "jaguar-backup-2026-12-13.json" */
export function backupFileName(now: number): string {
  return `jaguar-backup-${new Date(now).toISOString().slice(0, 10)}.json`;
}

export type ReadResult =
  { ok: true; backup: Backup; items: number } | { ok: false; reason: string };

const NOT_OURS = "This isn't a Jaguar backup file. Choose a file made with Download backup.";

/** Check a chosen file's text. Nothing is written here. */
export function readBackup(text: unknown): ReadResult {
  if (typeof text !== "string" || !text.trim()) return { ok: false, reason: NOT_OURS };
  if (text.length > MAX_BACKUP_CHARS)
    return { ok: false, reason: "This file is too big to be a Jaguar backup." };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: NOT_OURS };
  }
  if (!raw || typeof raw !== "object") return { ok: false, reason: NOT_OURS };
  const b = raw as Record<string, unknown>;
  if (b.format !== BACKUP_FORMAT) return { ok: false, reason: NOT_OURS };
  if (b.version !== BACKUP_VERSION)
    return {
      ok: false,
      reason: "This backup was made by a newer Jaguar. Refresh the page and try again.",
    };
  const data = b.data;
  if (!data || typeof data !== "object" || Array.isArray(data))
    return { ok: false, reason: "This backup is damaged: it has no data." };
  const entries = Object.entries(data as Record<string, unknown>);
  if (entries.length > MAX_ITEMS)
    return { ok: false, reason: "This backup is damaged: it has far too many items." };
  const clean: Record<string, string> = {};
  for (const [key, value] of entries) {
    // Anything that isn't one of Jaguar's own items is left out, never written.
    if (!backedUp(key) || typeof value !== "string") continue;
    clean[key] = value;
  }
  const items = Object.keys(clean).length;
  if (!items) return { ok: false, reason: "This backup is empty: there's nothing to restore." };
  const createdAt = Number.isFinite(b.createdAt) ? (b.createdAt as number) : 0;
  return {
    ok: true,
    items,
    backup: { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt, data: clean },
  };
}

export type RestoreResult = { ok: true; written: number } | { ok: false; reason: string };

/** Write the backup's items; on any failure, put every item back as it was. */
export function restoreBackup(store: ItemStore, backup: Backup): RestoreResult {
  const before = new Map<string, string | null>();
  try {
    for (const [key, value] of Object.entries(backup.data)) {
      if (!backedUp(key)) continue;
      before.set(key, store.getItem(key));
      store.setItem(key, value);
    }
    return { ok: true, written: before.size };
  } catch {
    for (const [key, value] of before) {
      try {
        // Remove first, so putting the old value back has the space it had before.
        store.removeItem(key);
        if (value !== null) store.setItem(key, value);
      } catch {
        // Can't happen in practice: the old value fitted before the restore began.
      }
    }
    return {
      ok: false,
      reason:
        "The browser ran out of space, so nothing was changed. Free some space (or use a fresh browser) and try again.",
    };
  }
}
