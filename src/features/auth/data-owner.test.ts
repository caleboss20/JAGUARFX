import { describe, expect, it } from "vitest";
import { GUEST, hadAccount, OWNER_KEY, switchDataOwner } from "./data-owner";

/** A tiny in-memory localStorage. */
function store(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe("each account has its own data on this browser", () => {
  it("a guest's practice becomes the first account's", () => {
    const s = store({ "jaguar-paper-v1": "guest trades" });
    expect(switchDataOwner(s, "kofi")).toBe("adopted");
    expect(s.getItem("jaguar-paper-v1")).toBe("guest trades");
    expect(s.getItem(OWNER_KEY)).toBe("kofi");
  });

  it("logging out puts it away; a new account starts fresh; logging back in brings it back", () => {
    const s = store({
      "jaguar-paper-v1": "kofi trades",
      "jaguar-theme": "dark",
      [OWNER_KEY]: "kofi",
    });
    // Log out: guest starts clean, theme stays.
    expect(switchDataOwner(s, GUEST)).toBe("switched");
    expect(s.getItem("jaguar-paper-v1")).toBeNull();
    expect(s.getItem("jaguar-theme")).toBe("dark");
    expect(s.getItem(OWNER_KEY)).toBeNull();
    // A new account signs up: fresh (the empty guest is adopted).
    expect(switchDataOwner(s, "ama")).toBe("adopted");
    expect(s.getItem("jaguar-paper-v1")).toBeNull();
    s.setItem("jaguar-paper-v1", "ama trades");
    // Kofi logs in on the same browser: Ama's is put away, Kofi's comes back.
    expect(switchDataOwner(s, "kofi")).toBe("switched");
    expect(s.getItem("jaguar-paper-v1")).toBe("kofi trades");
    // And Ama gets hers back.
    expect(switchDataOwner(s, "ama")).toBe("switched");
    expect(s.getItem("jaguar-paper-v1")).toBe("ama trades");
  });

  it("does nothing when the owner is already right", () => {
    const s = store({ "jaguar-paper-v1": "x", [OWNER_KEY]: "kofi" });
    expect(switchDataOwner(s, "kofi")).toBe("same");
  });

  it("knows when someone has logged in here before", () => {
    const s = store({ "jaguar-paper-v1": "guest trades" });
    expect(hadAccount(s)).toBe(false);
    switchDataOwner(s, "kofi");
    expect(hadAccount(s)).toBe(true);
    switchDataOwner(s, GUEST);
    expect(hadAccount(s)).toBe(true);
  });
});
