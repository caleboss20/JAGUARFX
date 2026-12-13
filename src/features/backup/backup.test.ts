import { describe, expect, it } from "vitest";
import {
  backedUp,
  backupFileName,
  makeBackup,
  readBackup,
  restoreBackup,
  type ItemStore,
} from "./backup";

/** A storage like the browser's: `room` is how many characters it can hold in all. */
function store(
  items: Record<string, string> = {},
  room = Infinity,
): ItemStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(items));
  const used = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      const after = used() - (map.has(k) ? k.length + map.get(k)!.length : 0) + k.length + v.length;
      if (after > room) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem: (k) => void map.delete(k),
  };
}

const NOW = Date.UTC(2026, 11, 13, 9);

describe("what goes in a backup", () => {
  it("takes your data, not the device's or the sync's bookkeeping", () => {
    expect(backedUp("jaguar-paper-v1")).toBe(true);
    expect(backedUp("jaguar-journal-reviews-v1")).toBe(true);
    expect(backedUp("jaguar-theme")).toBe(false);
    expect(backedUp("jaguar-vault:someone")).toBe(false);
    expect(backedUp("jaguar-sync-base")).toBe(false);
    expect(backedUp("other-app")).toBe(false);
    expect(backedUp("jaguar-<script>")).toBe(false);
  });

  it("makes a file of every data item, with a dated name", () => {
    const s = store({ "jaguar-paper-v1": '{"balance":1}', "jaguar-theme": "dark", x: "1" });
    const b = makeBackup(s, NOW);
    expect(b.data).toEqual({ "jaguar-paper-v1": '{"balance":1}' });
    expect(backupFileName(NOW)).toBe("jaguar-backup-2026-12-13.json");
  });
});

describe("reading a file", () => {
  const good = JSON.stringify(
    makeBackup(store({ "jaguar-paper-v1": "{}", "jaguar-notes-v1": "[]" }), NOW),
  );

  it("accepts Jaguar's own backup", () => {
    const r = readBackup(good);
    expect(r.ok && r.items).toBe(2);
  });

  it("refuses anything else, in plain words", () => {
    for (const bad of [
      "",
      "not json",
      "[]",
      '{"format":"x"}',
      JSON.stringify({ format: "jaguar-backup", version: 9, data: {} }),
    ])
      expect(readBackup(bad).ok).toBe(false);
    expect(
      readBackup(JSON.stringify({ format: "jaguar-backup", version: 1, data: {} })),
    ).toMatchObject({ ok: false });
    expect(readBackup(5)).toMatchObject({ ok: false });
  });

  it("leaves out items that aren't Jaguar data, and values that aren't text", () => {
    const r = readBackup(
      JSON.stringify({
        format: "jaguar-backup",
        version: 1,
        createdAt: NOW,
        data: {
          "jaguar-paper-v1": "{}",
          "jaguar-theme": "dark",
          "evil-key": "x",
          "jaguar-notes-v1": 5,
          __proto__: "x",
        },
      }),
    );
    expect(r.ok && Object.keys(r.backup.data)).toEqual(["jaguar-paper-v1"]);
  });
});

describe("restoring", () => {
  it("writes the backup's items and keeps everything else", () => {
    const s = store({ "jaguar-paper-v1": "old", "jaguar-notes-v1": "keep me" });
    const r = restoreBackup(s, {
      format: "jaguar-backup",
      version: 1,
      createdAt: NOW,
      data: { "jaguar-paper-v1": "new" },
    });
    expect(r).toEqual({ ok: true, written: 1 });
    expect(s.map.get("jaguar-paper-v1")).toBe("new");
    expect(s.map.get("jaguar-notes-v1")).toBe("keep me");
  });

  it("puts everything back if the browser runs out of space halfway", () => {
    // Room for the account, not for the notes too.
    const s = store({ "jaguar-paper-v1": "old" }, "jaguar-paper-v1".length + 10);
    const r = restoreBackup(s, {
      format: "jaguar-backup",
      version: 1,
      createdAt: NOW,
      data: { "jaguar-paper-v1": "new", "jaguar-notes-v1": "too big" },
    });
    expect(r.ok).toBe(false);
    expect(s.map.get("jaguar-paper-v1")).toBe("old");
    expect(s.map.has("jaguar-notes-v1")).toBe(false);
  });
});
