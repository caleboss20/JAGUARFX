import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// server-hunt is server-only; the guard package throws outside Next's server build.
vi.mock("server-only", () => ({}));
vi.mock("@/features/market/forex-feed", () => ({ getForexCandles: vi.fn(async () => []) }));
const sendNotification = vi.fn();
vi.mock("web-push", () => {
  class WebPushError extends Error {
    constructor(public statusCode: number) {
      super(`push ${statusCode}`);
    }
  }
  return { sendNotification: (...a: unknown[]) => sendNotification(...a), WebPushError };
});

const { huntOnServer } = await import("./server-hunt");
const { WebPushError } = (await import("web-push")) as unknown as {
  WebPushError: new (code: number) => Error;
};
const { makeSetup } = await import("./hunt");
type Bar = import("./hunt").Bar;

const MIN = 60_000;
const MINUTE_START = 1_800_000_000_000 - (1_800_000_000_000 % MIN);
const NOW = MINUTE_START + 10_000;
const UID = "user-1";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";

function bars(closes: number[], start: number): Bar[] {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { t: start + i * MIN, o, h: Math.max(o, c) + 0.2, l: Math.min(o, c) - 0.2, c };
  });
}
/** A climb, then a candle that pokes above the high and closes back inside. */
function sweepHigh(scale: number, start: number): Bar[] {
  const list = bars(
    Array.from({ length: 30 }, (_, i) => (100 + (i % 10)) * scale),
    start,
  );
  const last = list.at(-1)!;
  list.push({ t: last.t + MIN, o: last.c, h: 115 * scale, l: 107 * scale, c: 108 * scale });
  return list;
}

const setup = makeSetup({
  bars: sweepHigh(1, 0),
  index: 30,
  symbol: "BTCUSDT",
  interval: "1m",
  source: "chart",
  now: 1,
})!;
// The live chart ends with the sweep on the candle that just closed.
const live = sweepHigh(2, MINUTE_START - 31 * MIN);
const binanceRows = live.map((b) => [b.t, String(b.o), String(b.h), String(b.l), String(b.c), "1"]);

const device = {
  endpoint: ENDPOINT,
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
  added: 1,
  label: "Android phone",
};

/** A pretend database: the two functions, with the same guarded save. */
function fakeDb(rows: Record<string, string>, heartbeatAt?: number) {
  let clock = 0;
  const store = new Map<string, { value: string; updated_at: string }>();
  for (const [k, v] of Object.entries(rows)) store.set(k, { value: v, updated_at: `t${clock++}` });
  if (heartbeatAt)
    store.set("jaguar-heartbeat", { value: "1", updated_at: new Date(heartbeatAt).toISOString() });
  const saves: { k: string; v: string }[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (args.secret !== "s3cret") return { data: null, error: { message: "not allowed" } };
    if (name === "hunt_fetch")
      return {
        data: [...store].map(([key, r]) => ({ user_id: UID, key, ...r })),
        error: null,
      };
    if (name === "hunt_save") {
      const k = args.k as string;
      const cur = store.get(k);
      const ok = args.expected === null ? !cur : cur?.updated_at === args.expected;
      if (ok) {
        store.set(k, { value: args.v as string, updated_at: `t${clock++}` });
        saves.push({ k, v: args.v as string });
      }
      return { data: ok, error: null };
    }
    return { data: null, error: { message: "unknown" } };
  });
  return { sb: { rpc } as never, store, saves, rpc };
}

const baseRows = () => ({
  "jaguar-hunt-setups": JSON.stringify([setup]),
  "jaguar-hunt-min-rr": "0",
  "server:push-devices": JSON.stringify([device]),
});

const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(binanceRows)));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
  vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  sendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
  fetchMock.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("huntOnServer", () => {
  it("with no tab open: saves the match, remembers it was sent, and alerts the phone once", async () => {
    const db = fakeDb(baseRows());
    const r = await huntOnServer(db.sb, "s3cret", NOW, NOW + 30_000);
    expect(r.alerts).toBe(1);
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [sub, payload] = sendNotification.mock.calls[0];
    expect(sub.endpoint).toBe(ENDPOINT);
    const alert = JSON.parse(payload);
    expect(alert.title).toBe("There's prey out there");
    expect(alert.url).toMatch(/^\/hunt\?match=/);
    expect(db.saves.map((s) => s.k)).toEqual(["jaguar-hunt-matches", "server:hunt-sent"]);
    expect(JSON.parse(db.store.get("jaguar-hunt-matches")!.value)).toHaveLength(1);

    // The next minute's run sees the same candle: no second alert.
    const again = await huntOnServer(db.sb, "s3cret", NOW, NOW + 30_000);
    expect(again.alerts).toBe(0);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("with a tab open: alerts the phone but leaves Hunt's list to the tab", async () => {
    const db = fakeDb(baseRows(), NOW - 30_000);
    const r = await huntOnServer(db.sb, "s3cret", NOW, NOW + 30_000);
    expect(r.alerts).toBe(1);
    expect(db.saves.map((s) => s.k)).toEqual(["server:hunt-sent"]);
  });

  it("removes a device whose push address is gone", async () => {
    sendNotification.mockRejectedValue(new WebPushError(410));
    const db = fakeDb(baseRows());
    await huntOnServer(db.sb, "s3cret", NOW, NOW + 30_000);
    expect(JSON.parse(db.store.get("server:push-devices")!.value)).toEqual([]);
  });

  it("never fetches a market that isn't on Jaguar's list, or sends to an unknown host", async () => {
    const evil = { ...setup, id: "evil", symbol: "BTCUSDT&interval=1m#../../admin" };
    const db = fakeDb({
      ...baseRows(),
      "jaguar-hunt-setups": JSON.stringify([evil]),
      "server:push-devices": JSON.stringify([
        device,
        { ...device, endpoint: "https://169.254.169.254/x" },
      ]),
    });
    const r = await huntOnServer(db.sb, "s3cret", NOW, NOW + 30_000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r).toEqual({ people: 0, charts: 0, alerts: 0, saved: 0 });

    const ok = fakeDb({
      ...baseRows(),
      "server:push-devices": JSON.stringify([
        { ...device, endpoint: "https://169.254.169.254/x" },
        device,
      ]),
    });
    await huntOnServer(ok.sb, "s3cret", NOW, NOW + 30_000);
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(sendNotification.mock.calls[0][0].endpoint).toBe(ENDPOINT);
  });

  it("does nothing when Hunt is off, push isn't set up, or the secret is wrong", async () => {
    const off = fakeDb({ ...baseRows(), "jaguar-hunt-on": "false" });
    expect((await huntOnServer(off.sb, "s3cret", NOW, NOW + 30_000)).people).toBe(0);

    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    const noKeys = fakeDb(baseRows());
    await huntOnServer(noKeys.sb, "s3cret", NOW, NOW + 30_000);
    expect(noKeys.rpc).not.toHaveBeenCalled();
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");

    const wrong = fakeDb(baseRows());
    expect(await huntOnServer(wrong.sb, "nope", NOW, NOW + 30_000)).toEqual({
      people: 0,
      charts: 0,
      alerts: 0,
      saved: 0,
    });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("damaged saved data skips quietly, never a crash", async () => {
    const db = fakeDb({
      ...baseRows(),
      "jaguar-hunt-setups": "{oops",
      "jaguar-hunt-matches": "[1,2",
    });
    await expect(huntOnServer(db.sb, "s3cret", NOW, NOW + 30_000)).resolves.toMatchObject({
      alerts: 0,
    });
  });
});
