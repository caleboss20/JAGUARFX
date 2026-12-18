/**
 * Saved data is read back with suspicion. A value in localStorage may be cut
 * off, edited by hand, written by an older or newer Jaguar, or pulled from
 * another device. These turn anything odd into an empty but valid value, so a
 * damaged save never takes a page down.
 */

/** A list of records: anything else is an empty list, and odd items are left out. */
export function asList<T extends object>(value: unknown): T[] {
  return Array.isArray(value)
    ? (value.filter((x) => x !== null && typeof x === "object" && !Array.isArray(x)) as T[])
    : [];
}

/** A list of plain values (names, numbers): anything else is an empty list. Check each item. */
export const asValues = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A plain object, or null. */
export function asRecord<T extends object>(value: unknown): T | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as T) : null;
}

/** JSON text read back as `fallback`'s kind (list or object), or `fallback` itself. */
export function parseStored<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (Array.isArray(fallback))
    return Array.isArray(value) ? (value.filter((x) => x != null) as T) : fallback;
  if (fallback !== null && typeof fallback === "object") return (asRecord(value) as T) ?? fallback;
  return typeof value === typeof fallback ? (value as T) : fallback;
}
