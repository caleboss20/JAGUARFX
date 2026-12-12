import { describe, expect, it } from "vitest";
import {
  addDevice,
  addSent,
  deviceLabel,
  MAX_DEVICES,
  MAX_SENT,
  parseDevice,
  parseDevices,
  parseSent,
  pushHostAllowed,
  removeDevice,
  type PushDevice,
} from "./push-devices";

const P256DH = "B".repeat(87);
const AUTH = "a".repeat(22);
const device = (endpoint: string, extra: Partial<PushDevice> = {}) => ({
  endpoint,
  keys: { p256dh: P256DH, auth: AUTH },
  added: 1,
  label: "Android phone",
  ...extra,
});

describe("pushHostAllowed (the server never calls any other address)", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://api.push.apple.com/abc",
    "https://wns2-db5p.notify.windows.com/w/?token=abc",
    "https://fcm.googleapis.com:443/fcm/send/abc",
  ])("accepts a real push service: %s", (url) => expect(pushHostAllowed(url)).toBe(true));

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc", // not https
    "https://fcm.googleapis.com.evil.com/x", // look-alike
    "https://evilfcm.googleapis.com/x",
    "https://push.apple.com/x", // the bare domain is not a push host
    "https://evilpush.apple.com/x",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest/meta-data", // cloud metadata
    "https://[::1]/x",
    "https://user:pass@fcm.googleapis.com/x", // credentials in the address
    "https://fcm.googleapis.com:8443/x", // another port
    "https://fcm.googleapis.com./x", // trailing dot
    "javascript:alert(1)",
    "file:///etc/passwd",
    "not a url",
    "",
  ])("refuses %s", (url) => expect(pushHostAllowed(url)).toBe(false));

  it("refuses an address that is far too long", () => {
    expect(pushHostAllowed(`https://fcm.googleapis.com/${"a".repeat(2000)}`)).toBe(false);
  });
  it("refuses something that isn't text", () => {
    expect(pushHostAllowed(42 as unknown as string)).toBe(false);
  });
});

describe("parseDevice", () => {
  it("keeps a good device", () => {
    expect(parseDevice(device("https://fcm.googleapis.com/fcm/send/abc"))?.label).toBe(
      "Android phone",
    );
  });
  it("drops a device on an unknown host, or with bad keys", () => {
    expect(parseDevice(device("https://evil.example/x"))).toBeNull();
    expect(
      parseDevice({ ...device("https://fcm.googleapis.com/a"), keys: { p256dh: "x", auth: AUTH } }),
    ).toBeNull();
    expect(
      parseDevice({
        ...device("https://fcm.googleapis.com/a"),
        keys: { p256dh: P256DH, auth: "<script>" },
      }),
    ).toBeNull();
    expect(parseDevice(null)).toBeNull();
    expect(parseDevice("text")).toBeNull();
  });
  it("cleans the label (it's shown in a list)", () => {
    const d = parseDevice(device("https://fcm.googleapis.com/a", { label: "<b>Phone</b>" }));
    expect(d?.label).toBe("bPhone/b");
  });
});

describe("parseDevices", () => {
  it("is empty for damaged or odd saved values", () => {
    expect(parseDevices(null)).toEqual([]);
    expect(parseDevices("{")).toEqual([]);
    expect(parseDevices('{"a":1}')).toEqual([]);
  });
  it("keeps at most MAX_DEVICES, without repeats", () => {
    const list = Array.from({ length: 12 }, (_, i) =>
      device(`https://fcm.googleapis.com/fcm/send/${i % 7}`),
    );
    const out = parseDevices(JSON.stringify(list));
    expect(out).toHaveLength(MAX_DEVICES);
    expect(new Set(out.map((d) => d.endpoint)).size).toBe(MAX_DEVICES);
  });
});

describe("addDevice / removeDevice", () => {
  it("puts the newest first, refreshes a known one and drops the oldest past the cap", () => {
    let list: PushDevice[] = [];
    for (let i = 0; i < MAX_DEVICES + 2; i++)
      list = addDevice(list, device(`https://fcm.googleapis.com/${i}`));
    expect(list).toHaveLength(MAX_DEVICES);
    expect(list[0].endpoint).toBe(`https://fcm.googleapis.com/${MAX_DEVICES + 1}`);
    list = addDevice(list, device(`https://fcm.googleapis.com/3`, { added: 9 }));
    expect(list[0].added).toBe(9);
    expect(list.filter((d) => d.endpoint.endsWith("/3"))).toHaveLength(1);
    expect(
      removeDevice(list, "https://fcm.googleapis.com/3").some((d) => d.endpoint.endsWith("/3")),
    ).toBe(false);
  });
});

describe("the sent list", () => {
  it("reads only short strings, and never repeats a moment", () => {
    expect(parseSent('["a", 1, null, "b"]')).toEqual(["a", "b"]);
    expect(parseSent("oops")).toEqual([]);
    expect(addSent(["a", "b"], ["b", "c"])).toEqual(["b", "c", "a"]);
  });
  it("keeps the newest MAX_SENT", () => {
    const old = Array.from({ length: MAX_SENT }, (_, i) => `old${i}`);
    const out = addSent(old, ["new"]);
    expect(out).toHaveLength(MAX_SENT);
    expect(out[0]).toBe("new");
  });
});

describe("deviceLabel", () => {
  it("names the device plainly", () => {
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile")).toBe("Android phone");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("Windows computer");
    expect(deviceLabel("something else")).toBe("Computer");
  });
});
