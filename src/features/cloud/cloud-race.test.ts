/**
 * The bug behind "replay jumps back to now" and "notes go back to the start":
 * a pull running while a push was still sending took this browser's own copy
 * from seconds ago for news from elsewhere, wrote it over what was just typed,
 * and reloaded the page.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- A tiny stand-in for the account's table ----
let rows = new Map<string, { value: string; updated_at: string }>();
let clock = 0;
const stamp = () => new Date(Date.UTC(2026, 0, 1) + ++clock * 1000).toISOString();
function table() {
  let since = "";
  let skip = "";
  const q = {
    select: () => q,
    neq: (_: string, v: string) => ((skip = v), q),
    gt: (_: string, v: string) => ((since = v), q),
    order: async () => {
      await wait(5);
      const data = [...rows]
        .map(([key, r]) => ({ key, ...r }))
        .filter((r) => r.key !== skip && (!since || r.updated_at > since))
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at));
      return { data, error: null };
    },
    upsert: async ({ key, value }: { key: string; value: string }) => {
      rows.set(key, { value, updated_at: stamp() }); // saved at once...
      await wait(40); // ...but the answer is slow
      return { error: null };
    },
    delete: () => ({ eq: async () => ({ error: null }) }),
  };
  return q;
}
vi.mock("@/lib/supabase", () => ({ supabase: () => ({ from: () => table() }) }));

// ---- A browser, just enough of one ----
function storage() {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}
const reload = vi.fn();
beforeEach(() => {
  rows = new Map();
  reload.mockClear();
  Object.assign(globalThis, {
    localStorage: storage(),
    sessionStorage: storage(),
    window: {
      location: { reload },
      setInterval: () => 0,
      clearInterval: () => {},
      setTimeout,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    document: {
      visibilityState: "visible",
      activeElement: null,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  });
});

describe("cloud save never undoes what you just did", () => {
  it("typing while a save is on its way, then a pull: your text stays, no reload", async () => {
    const { runCloudSync, pullNow, pushNow } = await import("./cloud-sync");
    const { OWNER_KEY } = await import("@/features/auth/data-owner");
    localStorage.setItem(OWNER_KEY, "u1");
    runCloudSync("u1");
    await wait(20); // the first pull

    localStorage.setItem("jaguar-notes-v1", '"first words"');
    const sending = pushNow(); // goes up slowly
    await wait(10);
    localStorage.setItem("jaguar-notes-v1", '"first words and more"'); // still typing
    const pulling = pullNow(); // you came back to the tab
    await Promise.all([sending, pulling]);

    expect(localStorage.getItem("jaguar-notes-v1")).toBe('"first words and more"');
    expect(reload).not.toHaveBeenCalled();
    runCloudSync(null);
  });

  it("a real change from your other device still comes in (and the page reloads to show it)", async () => {
    const { runCloudSync, pullNow } = await import("./cloud-sync");
    const { OWNER_KEY } = await import("@/features/auth/data-owner");
    localStorage.setItem(OWNER_KEY, "u1");
    runCloudSync("u1");
    await wait(20);
    rows.set("jaguar-notes-v1", { value: '"written on the laptop"', updated_at: stamp() });
    await pullNow();
    expect(localStorage.getItem("jaguar-notes-v1")).toBe('"written on the laptop"');
    expect(reload).toHaveBeenCalledTimes(1);
    runCloudSync(null);
  });
});
