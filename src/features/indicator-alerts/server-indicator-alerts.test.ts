import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The job is server-only; the guard package throws outside Next's server build.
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

const { indicatorAlertsOnServer } = await import("./server-indicator-alerts");
const { WebPushError } = (await import("web-push")) as unknown as {
  WebPushError: new (code: number) => Error;
};

const H = 3_600_000;
const HOUR_START = Math.floor(1_800_000_000_000 / H) * H;
const NOW = HOUR_START + 10_000;
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const ALERTS = "jaguar-indicator-alerts";
const SENT = "server:indicator-sent";

/** RSI near 50, then a sharp fall on the candle that just closed. */
const closes = [...Array.from({ length: 40 }, (_, i) => 100 + (i % 2)), 90];
const rows = closes.map((c, i) => {
  const t = HOUR_START - (closes.length - i) * H;
  return [t, String(c), String(c), String(c), String(c), "1"];
});
const candle = HOUR_START - H;

const alert = {
  id: "ia-1",
  symbol: "BTCUSDT",
  interval: "1h",
  rule: { kind: "rsi", length: 14, level: 30, cross: "below" },
  createdAt: HOUR_START - 10 * H,
};
const device = {
  endpoint: ENDPOINT,
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
  added: 1,
  label: "Android phone",
};

/** A pretend database: the two functions, with the same guarded save. */
function fakeDb(items: Record<string, string>, heartbeatAt?: number) {
  let clock = 0;
  const store = new Map<string, { value: string; updated_at: string }>();
  for (const [k, v] of Object.entries(items)) store.set(k, { value: v, updated_at: `t${clock++}` });
  if (heartbeatAt)
    store.set("jaguar-heartbeat", { value: "1", updated_at: new Date(heartbeatAt).toISOString() });
  const saves: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (args.secret !== "s3cret") return { data: null, error: { message: "not allowed" } };
    if (name === "indicator_fetch")
      return { data: [...store].map(([key, r]) => ({ user_id: "u1", key, ...r })), error: null };
    const k = args.k as string;
    const cur = store.get(k);
    const ok = args.expected === null ? !cur : cur?.updated_at === args.expected;
    if (ok) {
      store.set(k, { value: args.v as string, updated_at: `t${clock++}` });
      saves.push(k);
    }
    return { data: ok, error: null };
  });
  return { sb: { rpc } as never, store, saves, rpc };
}
const items = (over: Record<string, string> = {}) => ({
  [ALERTS]: JSON.stringify([alert]),
  "server:push-devices": JSON.stringify([device]),
  ...over,
});

const fetchMock = vi.fn(async () => new Response(JSON.stringify(rows)));
const run = (db: ReturnType<typeof fakeDb>, secret = "s3cret") =>
  indicatorAlertsOnServer(db.sb, secret, NOW, NOW + 30_000);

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

describe("indicatorAlertsOnServer", () => {
  it("with no tab open: alerts the phone once and marks the alert as rung", async () => {
    const db = fakeDb(items());
    expect((await run(db)).alerts).toBe(1);
    const push = JSON.parse(sendNotification.mock.calls[0][1]);
    expect(push.title).toContain("RSI (14) fell below 30");
    expect(push.url).toBe("/trade?symbol=BTCUSDT");
    expect(db.saves).toEqual([SENT, ALERTS]);
    expect(JSON.parse(db.store.get(ALERTS)!.value)[0].rangAt).toBe(candle);

    // The next minute sees the same candle: no second alert.
    expect((await run(db)).alerts).toBe(0);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("with a tab open: the phone still hears it, and the list is the tab's to change", async () => {
    const rung = JSON.stringify([{ ...alert, rangAt: candle }]); // the tab rang first
    const db = fakeDb(items({ [ALERTS]: rung }), NOW - 30_000);
    expect((await run(db)).alerts).toBe(1);
    expect(db.saves).toEqual([SENT]);
  });

  it("stays quiet for a once-only alert that rang on an earlier candle", async () => {
    const old = JSON.stringify([{ ...alert, rangAt: candle - 3 * H }]);
    expect((await run(fakeDb(items({ [ALERTS]: old })))).alerts).toBe(0);
  });

  it("sends nothing when it can't remember that it did", async () => {
    const db = fakeDb(items());
    db.rpc.mockImplementation(async (name: string) =>
      name === "indicator_fetch"
        ? {
            data: [...db.store].map(([key, r]) => ({ user_id: "u1", key, ...r })),
            error: null as never,
          }
        : { data: false as never, error: null as never },
    );
    expect((await run(db)).alerts).toBe(0);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("removes a device whose push address is gone", async () => {
    sendNotification.mockRejectedValue(new WebPushError(410));
    const db = fakeDb(items());
    await run(db);
    expect(JSON.parse(db.store.get("server:push-devices")!.value)).toEqual([]);
  });

  it("never fetches a market that isn't on Jaguar's list, or sends to an unknown host", async () => {
    const evil = JSON.stringify([{ ...alert, symbol: "BTCUSDT&x=../../admin" }]);
    expect((await run(fakeDb(items({ [ALERTS]: evil })))).people).toBe(0);
    const badHost = JSON.stringify([{ ...device, endpoint: "https://169.254.169.254/x" }]);
    expect((await run(fakeDb(items({ "server:push-devices": badHost })))).people).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("does nothing with the wrong secret, no push keys, or damaged data", async () => {
    expect((await run(fakeDb(items()), "nope")).alerts).toBe(0);
    expect((await run(fakeDb(items({ [ALERTS]: "{oops" })))).alerts).toBe(0);
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    const db = fakeDb(items());
    await run(db);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
