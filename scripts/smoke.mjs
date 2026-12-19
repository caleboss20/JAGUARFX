/**
 * The inversion test: "what would guarantee Jaguar fails?", tried for real in a
 * hidden browser. Damaged saved data, a chart that can't start, a drawing the
 * chart no longer knows, no connection.
 *
 *   npm run dev          (or next start)
 *   npm run smoke        BASE=http://localhost:3100 for another address
 *
 * Prices are made up, Supabase is blocked and the account is a stand-in, so
 * nothing real is read or changed. Needs Chrome or Edge (BROWSER=path if it
 * isn't found).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3000";
const ONLY = process.env.ONLY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser =
  process.env.BROWSER ??
  [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((p) => fs.existsSync(p));
if (!browser) throw new Error("No Chrome or Edge found: set BROWSER to its path");
const envFile = fs.existsSync(".env.local") ? fs.readFileSync(".env.local", "utf8") : "";
const projectRef = /NEXT_PUBLIC_SUPABASE_URL=["']?https:\/\/([a-z0-9]+)\./.exec(envFile)?.[1];

/** The made-up price at a moment (the same formula fakePrices uses in the page). */
const fakePrice = (t) => 46800 + 300 * Math.sin(t / 45e5) + 60 * Math.sin(t / 51e4);

// ---- Made-up prices, in the page ----
function fakePrices() {
  const price = (t) => 46800 + 300 * Math.sin(t / 45e5) + 60 * Math.sin(t / 51e4);
  const size = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "30m": 18e5, "1h": 36e5, "4h": 144e5 };
  const candles = (n, end, M) =>
    Array.from({ length: n }, (_, i) => {
      const t = end - (n - 1 - i) * M;
      const [o, c] = [price(t - M), price(t)];
      return [
        t,
        `${o}`,
        `${Math.max(o, c) + 20}`,
        `${Math.min(o, c) - 20}`,
        `${c}`,
        "5",
        t + M - 1,
      ];
    });
  const real = window.fetch;
  window.fetch = async (...a) => {
    const url = String(a[0]?.url ?? a[0]);
    if (!/klines|\/api\/forex\/candles/.test(url)) return real(...a);
    if (window.name === "offline") throw new TypeError("offline");
    const q = new URL(url, location.href).searchParams;
    const M = size[q.get("interval")] ?? 864e5;
    const end = Math.floor((Number(q.get("endTime")) || Date.now()) / M) * M;
    return new Response(JSON.stringify(candles(Number(q.get("limit")) || 500, end, M)));
  };
  const RealSocket = window.WebSocket;
  window.WebSocket = class extends EventTarget {
    static OPEN = 1;
    readyState = 0;
    constructor(url, p) {
      super();
      if (!/binance/.test(url)) return new RealSocket(url, p);
      const trades = [...url.matchAll(/([a-z]+)@(?:trade|aggTrade)/g)].map((m) => m[1]);
      const depth = /@depth20/.test(url);
      const tick = () => {
        if (window.name === "offline" || this.readyState !== 1) return;
        if (depth) {
          // The order book: 20 levels each side around the made-up price, one big order.
          const mid = price(Date.now());
          const level = (i, side) => [
            (mid + (side * (i + 1) * mid) / 10000).toFixed(2),
            String(i === 4 ? 25 : 1 + (i % 3) * 0.5),
          ];
          const data = JSON.stringify({
            lastUpdateId: 1,
            bids: Array.from({ length: 20 }, (_, i) => level(i, -1)),
            asks: Array.from({ length: 20 }, (_, i) => level(i, 1)),
          });
          const event = new MessageEvent("message", { data });
          this.onmessage?.(event);
          this.dispatchEvent(event);
          return;
        }
        // "badprice": broken prices only (0, negative, text, broken JSON, one wild jump),
        // which the price guard must skip.
        const bad = window.name === "badprice";
        this.badCount = (this.badCount ?? 0) + 1;
        if (bad && this.badCount % 5 === 0) {
          const event = new MessageEvent("message", { data: '{"stream":"x","data":{brok' });
          this.onmessage?.(event);
          this.dispatchEvent(event);
          return;
        }
        for (const s of trades) {
          const t = Date.now();
          const wrong = ["0", "-5", "abc", `${price(t) * (this.badCount === 3 ? 10 : 0)}`];
          const p = bad ? wrong[this.badCount % wrong.length] : `${price(t)}`;
          const data = { e: "trade", E: t, T: t, s: s.toUpperCase(), p, q: "1" };
          const event = new MessageEvent("message", {
            data: JSON.stringify({ stream: `${s}@trade`, data }),
          });
          this.onmessage?.(event);
          this.dispatchEvent(event);
        }
      };
      setTimeout(() => {
        this.readyState = 1;
        this.onopen?.(new Event("open"));
        this.dispatchEvent(new Event("open"));
        this.timer = setInterval(tick, 300);
      }, 50);
    }
    send() {}
    close() {
      this.readyState = 3;
      clearInterval(this.timer);
    }
  };
  if (window.name === "nochart") {
    HTMLCanvasElement.prototype.getContext = () => {
      throw new Error("no drawing here");
    };
  }
}

// ---- The browser ----
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jaguar-smoke-"));
const port = 9000 + Math.floor(Math.random() * 900);
const proc = spawn(
  browser,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${dir}`,
    "--no-first-run",
    "about:blank",
  ],
  { stdio: "ignore" },
);
let page;
for (let i = 0; i < 60 && !page; i++) {
  await sleep(250);
  page = await fetch(`http://127.0.0.1:${port}/json`)
    .then((r) => r.json())
    .then((l) => l.find((x) => x.type === "page"))
    .catch(() => undefined);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
let errors = [];
/** console.error lines: not failures by themselves, but they say why a page broke. */
let logged = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) waiting.get(d.id)?.(d.result);
  else if (d.method === "Runtime.exceptionThrown")
    errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 240));
  else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error")
    logged.push(d.params.args.map((a) => a.description ?? a.value).join(" "));
};
const send = (method, params = {}) =>
  new Promise((r) => {
    waiting.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
const js = async (code) => {
  const r = await send("Runtime.evaluate", {
    expression: `(async()=>{${code}})()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  return r.result.value;
};
const go = async (url) => {
  errors = [];
  logged = [];
  await send("Page.navigate", { url: BASE + url });
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    if (await js(`return document.readyState==="complete" && location.pathname!=="blank"`)) break;
  }
  await sleep(1200);
};
const until = async (code, ms = 15000) => {
  for (let t = 0; t < ms; t += 250) {
    if (await js(`return !!(${code})`)) return true;
    await sleep(250);
  }
  return false;
};
const mouse = (type, x, y) =>
  send("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: type === "mouseMoved" ? "none" : "left",
    buttons: type === "mousePressed" ? 1 : 0,
    clickCount: 1,
  });
const click = async (x, y) => {
  await mouse("mouseMoved", x, y);
  await mouse("mousePressed", x, y);
  await mouse("mouseReleased", x, y);
  await sleep(150);
};
const drag = async (x, y, a, b) => {
  await mouse("mouseMoved", x, y);
  await sleep(100);
  await mouse("mousePressed", x, y);
  for (let i = 1; i <= 10; i++) {
    await send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: x + ((a - x) * i) / 10,
      y: y + ((b - y) * i) / 10,
      button: "left",
      buttons: 1,
    });
    await sleep(20);
  }
  await mouse("mouseReleased", a, b);
  await sleep(400);
};

const get = (key) => js(`return JSON.parse(localStorage[${JSON.stringify(key)}] ?? "null")`);
/** A clean device with a stand-in account, then these values. */
const fresh = async (values = {}) => {
  await js(`window.name=""`);
  const account = {
    access_token: "x.y.z",
    refresh_token: "r",
    token_type: "bearer",
    expires_in: 99999,
    expires_at: Math.floor(Date.now() / 1000) + 99999,
    user: { id: "test-user", email: "t@example.test", user_metadata: {}, app_metadata: {} },
  };
  const all = {
    "jaguar-focus": "everything",
    "jaguar-data-owner": "test-user",
    "jaguar-trade-order-panel": "false",
    ...(projectRef ? { [`sb-${projectRef}-auth-token`]: JSON.stringify(account) } : {}),
    ...values,
  };
  await js(`localStorage.clear(); const v=${JSON.stringify(all)};
    for (const k in v) localStorage[k] = typeof v[k]==="string" ? v[k] : JSON.stringify(v[k]);`);
};
const BROKEN = `document.body.innerText.includes("stopped working")||document.body.innerText.includes("Application error")`;
const CHART = `document.querySelector('[aria-label^="Zoom in"]')`;

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setBlockedURLs", { urls: ["*supabase.co*"] });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${fakePrices})()` });
await send("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await go("/login");

// ---- The checks ----
let failed = 0;
const check = async (name, run) => {
  if (ONLY && !name.includes(ONLY)) return;
  let why;
  try {
    why = await run();
  } catch (e) {
    why = String(e).slice(0, 300);
  }
  if (why) failed++;
  console.log(why ? `FAIL  ${name}\n      ${why}` : `ok    ${name}`);
};

const PAGES =
  "/dashboard /trade /backtest /backtest/auto /challenges /hunt /journal /mirror /news /notes /performance /plan /reports /settings /import /guide /real /class".split(
    " ",
  );
/** Old addresses that lead to their new page. */
const MOVED = { "/performance": "/reports", "/import": "/real/import" };
const price = 46800;
const position = (more = {}) => ({
  id: "p1",
  symbol: "BTCUSDT",
  side: "buy",
  size: 0.01,
  entry: price,
  stopLoss: price - 800,
  initialStopLoss: price - 800,
  takeProfit: price + 900,
  openedAt: Date.now() - 36e5,
  leverage: 10,
  startSize: 0.01,
  balanceAtOpen: 10000,
  ...more,
});
const account = (positions) => ({
  startingBalance: 10000,
  balance: 10000,
  positions,
  pending: [],
  closed: [],
});
const velaDoc = (id, type) => ({
  id,
  type: "vela",
  a: { time: Date.now() / 1000 - 9000, price },
  doc: {
    id,
    type,
    paneId: "price",
    anchors: [
      { time: Date.now() - 9e6, price },
      { time: Date.now() - 3e6, price: price + 100 },
    ],
    style: { lineColor: "#2962ff", lineWidth: 2 },
    locked: false,
    visible: true,
  },
});

await check("every page opens", async () => {
  await fresh();
  const bad = [];
  for (const p of PAGES) {
    await go(p);
    const at = await js("return location.pathname");
    if (at !== (MOVED[p] ?? p)) bad.push(`${p} went to ${at}`);
    if (errors.length) bad.push(`${p}: ${errors[0]}`);
    if (await js(`return ${BROKEN}`)) bad.push(`${p} broke`);
  }
  return bad.join("\n      ");
});

await check("damaged saved data: every page still opens", async () => {
  const keys = [...new Set(source().match(/"jaguar-[a-z0-9-]+"/g))].map((k) => JSON.parse(k));
  const skip = ["jaguar-data-owner", "jaguar-focus"];
  const bad = [];
  for (const junk of ['{"cut off', "null", "[null]", '{"a":1}', "5"]) {
    for (const p of PAGES) {
      await fresh(Object.fromEntries(keys.filter((k) => !skip.includes(k)).map((k) => [k, junk])));
      await go(p);
      if (errors.length)
        bad.push(`${junk} on ${p}: ${errors[0]?.split("\n").slice(0, 3).join(" ")}`);
      else if (await js(`return ${BROKEN}`))
        bad.push(`${junk} on ${p}: ${logged.join(" ").slice(0, 400)}`);
    }
  }
  return bad.join("\n      ");
});

/**
 * An open trade whose stop is on the visible part of the chart. The made-up
 * price is a slow wave around 46,800: near its bottom a stop below the price is
 * off the screen (and near its top, one above), so the stop goes on the side
 * towards the middle. `tighter` is the way to drag it: 1 is down, -1 is up.
 */
function tradeWithVisibleStop() {
  // Around the made-up price right now, so the stop isn't already hit when the page opens.
  const live = fakePrice(Date.now());
  const long = live > 46800;
  const stop = long ? live - 150 : live + 150;
  return {
    tighter: long ? -1 : 1,
    trade: position({
      side: long ? "buy" : "sell",
      entry: live,
      stopLoss: stop,
      initialStopLoss: stop,
      takeProfit: long ? live + 900 : live - 900,
      // Opened just now: an hour-old trade is replayed over the last hour on load
      // (catch-up), and the made-up price can swing past this stop in an hour.
      openedAt: Date.now() - 5000,
    }),
  };
}

await check("stop loss can be dragged on the chart", async () => {
  const { trade, tighter } = tradeWithVisibleStop();
  await fresh({
    "jaguar-paper-v1": account([trade]),
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(1500);
  const before = (await get("jaguar-paper-v1")).positions[0].stopLoss;
  // Find the line: the pointer turns into a resize arrow over it. The chart may
  // still be settling its price scale right after loading (the line then sits
  // somewhere else for a moment), so the scan runs up to three times.
  for (let pass = 0; pass < 3; pass++, await sleep(1000))
    for (let y = 120; y < 860; y += 3) {
      await mouse("mouseMoved", 700, y);
      const over = await js(
        `return [...document.querySelectorAll("[data-jaguar-chart] *, [data-jaguar-chart]")].some(e=>e.style?.cursor==="ns-resize")`,
      );
      if (!over) continue;
      await drag(700, y, 700, y + 40 * tighter);
      const now = (await get("jaguar-paper-v1")).positions[0]?.stopLoss;
      if (now === undefined) {
        const t = (await get("jaguar-paper-v1")).closed?.[0];
        return `the trade closed while moving its stop (${t?.reason}: stop ${before} to ${t?.stopLoss}, closed at ${t?.exit}, made-up price ${fakePrice(Date.now()).toFixed(2)})`;
      }
      // Another line (the target, or the order ticket's draft stop): try the next one.
      if (now === before) {
        y += 12;
        continue;
      }
      return now < before === (tighter === 1) ? "" : `moved the wrong way: ${before} to ${now}`;
    }
  return "nothing moved it";
});

await check("drawings and indicators this Vela doesn't know are kept", async () => {
  await fresh({
    "jaguar-drawings-BTCUSDT": [velaDoc("old", "tool-from-the-future"), velaDoc("ok", "trendline")],
    "jaguar-vela-indicators": [
      { id: "a", type: "indicator-from-the-future", inputs: {} },
      { id: "b", type: "rsi", inputs: {} },
    ],
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(1000);
  await js(`document.querySelector('[aria-label^="More line"]').click(); await new Promise(r=>setTimeout(r,200));
    [...document.querySelectorAll('[role=menuitem]')].find(x=>x.textContent.startsWith("Trend line")).click()`);
  await click(500, 400);
  await click(700, 300);
  await sleep(500);
  const ids = (await get("jaguar-drawings-BTCUSDT")).map((d) => d.id);
  if (ids.length !== 3) return `${ids.length} drawings saved instead of 3`;
  if (!ids.includes("old")) return "the unknown drawing was lost";
  const studies = (await get("jaguar-vela-indicators")).map((s) => s.id).join();
  return studies === "a,b" ? "" : `indicators left: ${studies}`;
});

await check("no chart at all: trades carry on, and a stop still closes them", async () => {
  await fresh({ "jaguar-paper-v1": account([position({ stopLoss: price + 2000, side: "buy" })]) });
  await js(`window.name="nochart"`);
  await go("/trade");
  const closed = await until(
    `JSON.parse(localStorage["jaguar-paper-v1"]).closed?.length===1`,
    10000,
  );
  const text = await js("return document.body.innerText");
  if (!text.includes("Open positions")) return "the page went down with the chart";
  return closed ? "" : "the stop didn't close the trade";
});

await check("a broken live price (0, negative, text) never closes a trade", async () => {
  const live = fakePrice(Date.now());
  await fresh({
    "jaguar-paper-v1": account([
      position({
        entry: live,
        stopLoss: live - 150,
        initialStopLoss: live - 150,
        takeProfit: live + 900,
        openedAt: Date.now() - 5000,
      }),
    ]),
  });
  await js(`window.name="badprice"`);
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(6000);
  const state = await get("jaguar-paper-v1");
  await js(`window.name=""`);
  if (!state.positions?.length) {
    const t = state.closed?.[0];
    return `the trade closed on a broken price (${t?.reason} at ${t?.exit})`;
  }
  return "";
});

await check("no connection: saved candles show, with a note", async () => {
  await fresh();
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(500);
  await js(`window.name="offline"`);
  await go("/trade");
  return (await until(`document.body.innerText.includes("Showing saved candles")`, 8000))
    ? ""
    : "no saved candles";
});

await check("analysis mode: only the chart, and trading still works underneath", async () => {
  await fresh({
    "jaguar-work-mode": "analysis",
    "jaguar-paper-v1": account([position({ stopLoss: price + 2000 })]),
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  const text = await js("return document.body.innerText");
  for (const word of ["Balance", "Equity", "Open positions", "New order"])
    if (text.includes(word)) return `"${word}" still shows`;
  return (await until(`JSON.parse(localStorage["jaguar-paper-v1"]).closed?.length===1`, 8000))
    ? ""
    : "the stop didn't close the trade";
});

await check("analysis mode: a trade's stop and target can't be dragged", async () => {
  const { trade } = tradeWithVisibleStop();
  await fresh({
    "jaguar-work-mode": "analysis",
    "jaguar-paper-v1": account([trade]),
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(2500);
  // The same scan that finds the stop in Trade mode ("stop loss can be dragged").
  for (let y = 120; y < 860; y += 3) {
    await mouse("mouseMoved", 700, y);
    const over = await js(
      `return [...document.querySelectorAll("[data-jaguar-chart] *, [data-jaguar-chart]")].some(e=>e.style?.cursor==="ns-resize")`,
    );
    if (over) return `a line can be grabbed at ${y}px`;
  }
  return "";
});

await check("a long position box shows the trade's path (dashed line from the entry)", async () => {
  const now = Date.now();
  const start = now - 3 * 36e5;
  const entry = fakePrice(start);
  await fresh({
    "jaguar-chart-interval": "5m",
    "jaguar-drawings-BTCUSDT": [
      {
        id: "pos",
        type: "long",
        a: { time: start / 1000, price: entry },
        b: { time: (now + 2 * 36e5) / 1000, price: entry },
        sl: entry - 1000,
        tp: entry + 1000,
      },
    ],
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  const path = `[...document.querySelectorAll("svg line")].some(l=>l.getAttribute("stroke-dasharray")==="4 4" && l.getAttribute("stroke")==="#787b86")`;
  return (await until(path, 8000)) ? "" : "no dashed trade path on the position box";
});

await check(
  "the + beside the price gets a limit or stop order ready there (never sent)",
  async () => {
    await fresh({ "jaguar-trade-order-panel": "true" });
    await go("/trade");
    if (!(await until(CHART))) return "the chart didn't load";
    await sleep(1500);
    const box = await js(
      `const r=document.querySelector("[data-jaguar-chart]").getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height*0.3}`,
    );
    await mouse("mouseMoved", box.x, box.y);
    const plus = `document.querySelector('[aria-label="Add an alert, an order or a line at this price"]')`;
    if (!(await until(`!!${plus}`, 4000))) return "no + beside the price";
    await js(`${plus}.click()`);
    // Above the price buying waits for a breakout (a stop) and selling for a rise (a limit);
    // below it, the other way round; inside the spread both are limits (orderForLevel).
    const rows = `[...document.querySelectorAll("button")].map(b=>b.textContent.trim()).filter(t=>/^(Buy|Sell) (limit|stop) here$/.test(t))`;
    if (!(await until(`${rows}.length === 2`, 3000)))
      return "no buy and sell order rows in the + menu";
    const pair = (await js(`return ${rows}`)).sort().join(", ");
    const fair = [
      "Buy limit here, Sell stop here",
      "Buy stop here, Sell limit here",
      "Buy limit here, Sell limit here",
    ];
    if (!fair.includes(pair)) return `wrong orders for the price: ${pair}`;
    const before = (await get("jaguar-paper-v1"))?.positions?.length ?? 0;
    await js(
      `[...document.querySelectorAll("button")].find(b=>/^(Buy|Sell) limit here$/.test(b.textContent.trim())).click()`,
    );
    if (!(await until(`/Limit (buy|sell) ready/.test(document.body.innerText)`, 3000)))
      return "the order wasn't got ready";
    const after = (await get("jaguar-paper-v1"))?.positions?.length ?? 0;
    return after === before ? "" : "an order was placed from the chart without pressing Place";
  },
);

await check("the notes list can be resized, and folds away when dragged narrow", async () => {
  await fresh();
  await go("/notes");
  const edge = `document.querySelector('[role=separator][aria-label="Resize the notes list"]')`;
  if (!(await until(`!!${edge}`, 8000))) return "no edge to resize the notes list";
  const r = await js(
    `const b=${edge}.getBoundingClientRect(); return {x:b.left+b.width/2, y:b.top+40}`,
  );
  await drag(r.x, r.y, r.x + 120, r.y);
  await sleep(300);
  const wide = await get("jaguar-notes-list-width");
  if (!(wide > 300)) return `dragging didn't widen the list (${wide})`;
  const r2 = await js(
    `const b=${edge}.getBoundingClientRect(); return {x:b.left+b.width/2, y:b.top+40}`,
  );
  await drag(r2.x, r2.y, r2.x - 330, r2.y);
  await sleep(300);
  return (await get("jaguar-notes-list-hidden")) === true
    ? ""
    : "dragging it narrow didn't fold it away";
});

await check(
  "16 charts: one toolbar on top (like TradingView) and the same market on all",
  async () => {
    // A saved 16 (from before the cap) opens as 8.
    await fresh({ "jaguar-chart-layout": 16 });
    await go("/trade");
    if (!(await until(CHART, 20000))) return "the chart didn't load";
    await sleep(3000);
    const bar = `document.querySelector('[aria-label="Toolbar for the selected chart"]')`;
    if (!(await js(`return (${bar})?.childElementCount > 0`))) return "no toolbar across the top";
    const toolbars = await js(
      `return document.querySelectorAll('[aria-label="Chart layout"]').length`,
    );
    if (toolbars !== 1)
      return `${toolbars} toolbars on the page (want one, for the selected chart)`;
    const legends = await js(`return document.body.innerText.split("BTC/USD").length - 1`);
    return legends >= 8 ? "" : `only ${legends} charts show BTC/USD (the same market on all)`;
  },
);

await check("text can be written on top of a supply zone", async () => {
  const t = Date.now() / 1000;
  await fresh({
    "jaguar-drawings-BTCUSDT": [
      {
        id: "z",
        type: "supply",
        a: { time: t - 40000, price: 47500 },
        b: { time: t - 20000, price: 46000 },
      },
    ],
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(1000);
  await js(`const g=[...document.querySelectorAll('[aria-label^="More "][aria-label$=" tools"]')];
    for (const b of g) { b.click(); await new Promise(r=>setTimeout(r,150));
      const m=[...document.querySelectorAll('[role=menuitem]')].find(x=>x.textContent.trim().startsWith("Text"));
      if (m) { m.click(); break } b.click(); await new Promise(r=>setTimeout(r,80)) }`);
  await sleep(300);
  await click(700, 450);
  await sleep(600);
  const list = (await get("jaguar-drawings-BTCUSDT")) ?? [];
  return list.some((d) => d.type === "vela" && d.doc?.type === "text")
    ? ""
    : `no text was placed (${list.map((d) => d.doc?.type ?? d.type).join()})`;
});

await check("the watchlist is one click away on the Trade screen", async () => {
  await fresh();
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  const opened =
    await js(`const b=[...document.querySelectorAll('nav[aria-label="Watchlist, alerts and plan"] button')].find(x=>x.textContent.trim()==="Watchlist");
    if (!b) return "no Watchlist button on the right edge";
    b.click(); return "";`);
  if (opened) return opened;
  if (!(await until(`!!document.querySelector('aside[aria-label="Side panel"]')`, 4000)))
    return "the side panel didn't open";
  await sleep(300);
  const text = await js(
    `return document.querySelector('aside[aria-label="Side panel"]').innerText`,
  );
  if (!/ETH/.test(text)) return `the watchlist shows no markets (${text.slice(0, 120)})`;
  // A second click closes it again.
  await js(
    `[...document.querySelectorAll('nav[aria-label="Watchlist, alerts and plan"] button')].find(x=>x.textContent.trim()==="Watchlist").click()`,
  );
  return (await until(`!document.querySelector('aside[aria-label="Side panel"]')`, 4000))
    ? ""
    : "a second click didn't close it";
});

await check("the whiteboard chart type hides the candles but keeps the chart", async () => {
  // Strong green or red pixels on the chart canvases, left of the price scale (the candles).
  const candleInk = () =>
    js(`let n=0; for (const c of document.querySelectorAll("[data-jaguar-chart] canvas")) {
      let ctx; try { ctx=c.getContext("2d"); } catch { continue } if (!ctx || c.width<200) continue;
      const w=Math.floor(c.width*0.8), h=c.height; const d=ctx.getImageData(0,0,w,h).data;
      for (let i=0;i<d.length;i+=16){ const r=d[i],g=d[i+1],b=d[i+2],a=d[i+3];
        if (a>200 && (g-r>60&&g-b>20 || r-g>60&&r-b>20)) n++ } } return n`);
  await fresh({ "jaguar-chart-type": "candles" });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(1500);
  const withCandles = await candleInk();
  if (withCandles < 50) return `couldn't see the candles to compare (${withCandles} pixels)`;
  await fresh({ "jaguar-chart-type": "whiteboard" });
  await go("/trade");
  if (!(await until(CHART))) return "the whiteboard chart didn't load";
  await sleep(1500);
  const blank = await candleInk();
  return blank < withCandles / 20 ? "" : `candles still show (${blank} vs ${withCandles} pixels)`;
});

await check(
  "the watchlist shows Instrument, Last and Chg columns and its prices tick live",
  async () => {
    await fresh({ "jaguar-trade-side-tab": "watchlist" });
    await go("/trade");
    if (!(await until(CHART))) return "the chart didn't load";
    await js(`const b=[...document.querySelectorAll('nav[aria-label="Watchlist, alerts and plan"] button')].find(x=>x.textContent.trim()==="Watchlist");
    if (b && !document.querySelector('aside[aria-label="Side panel"]')) b.click();`);
    if (!(await until(`!!document.querySelector('aside[aria-label="Side panel"]')`, 4000)))
      return "the side panel didn't open";
    const btc = `[...document.querySelectorAll('aside[aria-label="Side panel"] li')].find(li=>/BTC/.test(li.innerText))?.innerText.replace(/\\s+/g," ")`;
    if (!(await until(`/[0-9]/.test(${btc} ?? "")`, 8000))) return "no BTC price in the watchlist";
    const panel = await js(
      `return document.querySelector('aside[aria-label="Side panel"]').innerText`,
    );
    if (!/Instrument/.test(panel) || !/Last/.test(panel) || !/Chg/.test(panel))
      return "no Instrument, Last and Chg columns";
    const first = await js(`return ${btc}`);
    // 15 s: late in the full run the machine is busy and the first ticks come slowly.
    return (await until(`(${btc}) !== ${JSON.stringify(first)}`, 15000))
      ? ""
      : `the BTC price didn't change (${first})`;
  },
);

await check("a new account sees its first three steps, and they tick themselves off", async () => {
  await fresh();
  await go("/dashboard");
  if (!(await until(`document.body.innerText.includes("Your first three steps")`, 8000)))
    return "no first-steps card on a new account";
  if (!(await js(`return document.body.innerText.includes("0 of 3 done")`))) return "not 0 of 3";
  // A practice trade with a stop: step 2 ticks itself off.
  await fresh({ "jaguar-paper-v1": account([position()]) });
  await go("/dashboard");
  if (!(await until(`document.body.innerText.includes("1 of 3 done")`, 8000)))
    return "a trade with a stop didn't tick off step 2";
  // All three done: the card goes away for good.
  await fresh({
    "jaguar-paper-v1": account([position()]),
    "jaguar-plans-v1": {
      plans: [{ id: "p", name: "Mine", criteria: [], risk: {} }],
      activeId: "p",
    },
    "jaguar-journal-reviews-v1": {
      t1: { followedPlan: true, reasons: [], mistakes: [], note: "" },
    },
  });
  await go("/dashboard");
  await sleep(2500);
  if (await js(`return document.body.innerText.includes("Your first three steps")`))
    return "the card still shows with all three done";
  return (await js(`return localStorage["jaguar-first-steps"]`)) === "done"
    ? ""
    : "all done wasn't remembered";
});

await check("backup: download all your data, restore it, refuse a wrong file", async () => {
  await fresh({ "jaguar-paper-v1": { ...account([]), balance: 12345 } });
  await go("/settings");
  if (
    !(await until(
      `[...document.querySelectorAll("button")].some(b=>b.textContent==="Download backup")`,
      8000,
    ))
  )
    return "no Download backup button";
  // Catch the file instead of saving it, and read it back.
  const file =
    await js(`let blob; const real=URL.createObjectURL; URL.createObjectURL=(b)=>{blob=b; return real(b)};
    [...document.querySelectorAll("button")].find(b=>b.textContent==="Download backup").click();
    URL.createObjectURL=real; return blob ? await blob.text() : null`);
  const backup = JSON.parse(file ?? "null");
  if (backup?.format !== "jaguar-backup") return "the download isn't a Jaguar backup";
  if (!String(backup.data["jaguar-paper-v1"]).includes("12345"))
    return "the backup is missing the account";
  if ("jaguar-theme" in backup.data) return "the backup holds device settings";
  // Change the balance, then restore the file through the real file picker.
  await js(
    `const a=JSON.parse(localStorage["jaguar-paper-v1"]); a.balance=1; localStorage["jaguar-paper-v1"]=JSON.stringify(a)`,
  );
  const pick = async (path) => {
    const { root } = await send("DOM.getDocument", {});
    const { nodeId } = await send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: 'input[aria-label="Choose a Jaguar backup file"]',
    });
    await send("DOM.setFileInputFiles", { nodeId, files: [path] });
    await sleep(500);
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jaguar-smoke-"));
  const wrong = path.join(dir, "wrong.json");
  fs.writeFileSync(wrong, JSON.stringify({ format: "something-else", data: {} }));
  await pick(wrong);
  if (!(await js(`return document.body.innerText.includes("isn't a Jaguar backup")`)))
    return "a wrong file wasn't refused";
  const good = path.join(dir, "backup.json");
  fs.writeFileSync(good, file);
  await pick(good);
  if (
    !(await until(
      `[...document.querySelectorAll("button")].some(b=>b.textContent==="Restore")`,
      4000,
    ))
  )
    return "no Restore confirmation";
  await js(`[...document.querySelectorAll("button")].find(b=>b.textContent==="Restore").click()`);
  await sleep(3000); // restores, then reloads the page
  const after = await get("jaguar-paper-v1");
  return after?.balance === 12345
    ? ""
    : `the restore didn't bring the balance back (${after?.balance})`;
});

await check("Alt+K keeps the tool on: two horizontal lines in a row", async () => {
  await fresh();
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(1000);
  await click(700, 300); // focus the page (no box focused)
  const altKey = async (key, code, vk) => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        modifiers: 1,
        key,
        code,
        windowsVirtualKeyCode: vk,
      });
    await sleep(300);
  };
  await altKey("k", "KeyK", 75);
  await altKey("h", "KeyH", 72);
  await click(700, 400);
  await sleep(500);
  await click(700, 520); // no tool picked again: keep drawing holds it
  await sleep(600);
  const list = (await get("jaguar-drawings-BTCUSDT")) ?? [];
  const lines = list.filter(
    (d) => d.type === "hline" || (d.type === "vela" && d.doc?.type === "hline"),
  );
  const kept = await js(`return localStorage["jaguar-draw-keep"]`);
  return lines.length >= 2 ? "" : `${lines.length} line(s) drawn, keep drawing saved as ${kept}`;
});

await check("Alt+H picks the horizontal line tool, like TradingView", async () => {
  await fresh();
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(1000);
  await click(700, 300); // focus the page (no box focused)
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    modifiers: 1,
    key: "h",
    code: "KeyH",
    windowsVirtualKeyCode: 72,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    modifiers: 1,
    key: "h",
    code: "KeyH",
    windowsVirtualKeyCode: 72,
  });
  await sleep(300);
  await click(700, 450);
  await sleep(600);
  const list = (await get("jaguar-drawings-BTCUSDT")) ?? [];
  // The chart may draw it with its own tools (saved as a Vela drawing of type "hline").
  return list.some((d) => d.type === "hline" || (d.type === "vela" && d.doc?.type === "hline"))
    ? ""
    : `no horizontal line was drawn (${list.map((d) => d.doc?.type ?? d.type).join() || "nothing"})`;
});

await check("board mode: Alt+B, then save the drawing as a plan step picture", async () => {
  const t = Date.now() / 1000;
  await fresh({
    "jaguar-chart-type": "heikin",
    "jaguar-plans-v1": {
      plans: [{ id: "p1", name: "My model", steps: ["Mark the structure", "Wait for the break"] }],
      activeId: "p1",
    },
    // One of our own drawings (the SVG layer), so the picture must include it.
    "jaguar-drawings-BTCUSDT": [
      {
        id: "z",
        type: "zone",
        a: { time: t - 30000, price: 46900 },
        b: { time: t - 9000, price: 46700 },
      },
    ],
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await click(700, 300);
  const altB = async () => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        modifiers: 1,
        key: "b",
        code: "KeyB",
        windowsVirtualKeyCode: 66,
      });
    await sleep(400);
  };
  await altB();
  if ((await js(`return localStorage["jaguar-chart-type"]`)) !== "whiteboard")
    return "Alt+B didn't switch to the board";
  const opened =
    await js(`const b=[...document.querySelectorAll("button")].find(x=>x.textContent.trim()==="Save to plan");
    if (!b) return "no Save to plan button on the board"; b.click(); return "";`);
  if (opened) return opened;
  await sleep(300);
  const picked =
    await js(`const m=[...document.querySelectorAll('[role=menuitem]')].find(x=>x.textContent.includes("Wait for the break"));
    if (!m) return "the plan's steps aren't listed"; m.click(); return "";`);
  if (picked) return picked;
  if (
    !(await until(
      `(JSON.parse(localStorage["jaguar-plans-v1"]).plans[0].stepPictures?.[1] ?? "").startsWith("data:image/jpeg;base64,")`,
      8000,
    ))
  )
    return "no picture was saved to step 2";
  await altB();
  return (await js(`return localStorage["jaguar-chart-type"]`)) === "heikin"
    ? ""
    : "Alt+B didn't go back to the chart type you had";
});

await check(
  "TradingView keyboard shortcuts: Ctrl+/, Alt+L, typing 15 for the timeframe, Shift+B",
  async () => {
    await fresh({ "jaguar-chart-interval": "5m" });
    await go("/trade");
    if (!(await until(CHART))) return "the chart didn't load";
    await click(700, 300);
    // Modifiers: Alt 1, Ctrl 2, Shift 8 (Chrome's numbers).
    const press = async (key, code, vk, modifiers = 0) => {
      for (const type of ["keyDown", "keyUp"])
        await send("Input.dispatchKeyEvent", {
          type,
          modifiers,
          key,
          code,
          windowsVirtualKeyCode: vk,
        });
      await sleep(350);
    };
    await press("/", "Slash", 191, 2);
    if (
      !(await js(
        `return !!document.querySelector("dialog[open]")?.textContent.includes("Keyboard shortcuts")`,
      ))
    )
      return "Ctrl+/ didn't open the shortcut list";
    await press("Escape", "Escape", 27);
    await press("l", "KeyL", 76, 1);
    if (!(await js(`return JSON.parse(localStorage["jaguar-price-scale"] || "{}").log === true`)))
      return "Alt+L didn't turn on the log scale";
    await press("l", "KeyL", 76, 1);
    await press("1", "Digit1", 49);
    if (!(await until(`!!document.querySelector("#interval-typed")`, 3000)))
      return "typing a number didn't open the timeframe box";
    await send("Input.insertText", { text: "5" });
    await press("Enter", "Enter", 13);
    if (!(await until(`localStorage["jaguar-chart-interval"] === "15m"`, 3000)))
      return `typing 15 didn't switch to 15 minutes (${await js(`return localStorage["jaguar-chart-interval"]`)})`;
    await press("B", "KeyB", 66, 8);
    return (await until(`document.body.innerText.includes("Buy ready")`, 3000))
      ? ""
      : "Shift+B didn't get a buy ready";
  },
);

await check(
  "beginners learn the keys: a tip after the third click, and starter keys in Ctrl+/",
  async () => {
    await fresh({});
    await go("/trade");
    if (!(await until(CHART))) return "the chart didn't load";
    const reset = `document.querySelector('[aria-label="Reset view (Alt+R)"]')`;
    if (!(await until(`!!${reset}`, 5000))) return "the Reset view button doesn't show its key";
    for (let i = 0; i < 2; i++) await js(`${reset}.click()`);
    await sleep(400);
    if (await js(`return document.body.innerText.includes("Faster next time")`))
      return "the tip showed before the third click";
    await js(`${reset}.click()`);
    if (!(await until(`document.body.innerText.includes("Faster next time: Alt+R")`, 3000)))
      return "no tip after three clicks on Reset view";
    await js(`document.querySelector('[aria-label="Keyboard shortcuts (Ctrl+/)"]').click()`);
    await sleep(400);
    return (await js(
      `return !!document.querySelector("dialog[open]")?.textContent.includes("Start with these")`,
    ))
      ? ""
      : "the keyboard button didn't open the list with the starter keys";
  },
);

await check("the right strip of icons tucks away to a handle and comes back", async () => {
  await fresh({});
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  const rail = `document.querySelector('nav[aria-label="Watchlist, alerts and plan"]')`;
  if (!(await until(`!!${rail}`, 5000))) return "no strip at the right edge";
  await js(`document.querySelector('[aria-label="Hide these icons"]').click()`);
  await sleep(300);
  if (await js(`return !!${rail}`)) return "the strip didn't hide";
  const handle = `document.querySelector('[aria-label="Show the watchlist, alerts and plan icons"]')`;
  if (!(await js(`return !!${handle}`))) return "no handle to bring it back";
  await js(`${handle}.click()`);
  await sleep(300);
  return (await js(`return !!${rail}`)) ? "" : "the handle didn't bring the strip back";
});

await check(
  "the order book (DOM tab) shows a live ladder and a click gets a limit order ready",
  async () => {
    await fresh({ "jaguar-trade-order-panel": "true", "jaguar-order-panel-tab": "dom" });
    await go("/trade");
    if (!(await until(CHART))) return "the chart didn't load";
    if (!(await until(`!!document.querySelector('[role=grid][aria-label="Order book"]')`, 8000)))
      return "the DOM tab shows no order book";
    const rows = await js(
      `return document.querySelectorAll('[role=grid][aria-label="Order book"] [role=row]').length`,
    );
    if (rows < 10) return `only ${rows} levels on the ladder`;
    if (!(await js(`return document.body.innerText.includes("spread")`)))
      return "no live price and spread row";
    if (
      !(await js(
        `return !!document.querySelector('[aria-label*="of the waiting orders are buyers"]')`,
      ))
    )
      return "no buyers against sellers bar";
    // The lowest bid on screen: buying there is below the price, so a limit order.
    const label =
      await js(`const b=[...document.querySelectorAll('[aria-label^="Buy limit at"]')].at(-1);
    if (!b || b.disabled) return ""; b.click(); return b.getAttribute("aria-label");`);
    if (!label) return "no level to click (or no live price yet)";
    if (!(await until(`document.body.innerText.includes("Limit buy ready")`, 3000)))
      return "clicking a level didn't get a limit buy ready";
    return (await js(
      `return document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim()`,
    )) === "Order"
      ? ""
      : "the panel didn't go back to the Order tab to check and place it";
  },
);

await check("an old or partial saved plan doesn't break the Trade page", async () => {
  await fresh({
    "jaguar-plans-v1": {
      plans: [{ id: "p1", name: "Old plan", risk: { riskPerTradePct: 1 } }],
      activeId: "p1",
    },
  });
  await go("/trade");
  if (!(await until(CHART))) return "the chart didn't load";
  await sleep(800);
  return errors.length ? errors[0] : "";
});

await check("a backtest with a damaged prop-firm challenge still opens", async () => {
  const session = (id, challenge) => ({
    id,
    name: `Challenge ${id}`,
    symbol: "BTCUSDT",
    interval: "1h",
    startAt: Date.now() - 30 * 864e5,
    cursor: 0,
    balance: 10000,
    riskPct: 1,
    rr: 2,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    open: [],
    trades: [],
    challenge,
  });
  const bad = [];
  for (const challenge of [
    "junk",
    { presetId: "no-such-firm", phase: 1 },
    { presetId: "ftmo-2", phase: 7 },
    { presetId: "ee-1-legacy", phase: 1, day: "odd", result: { status: "failed", at: "x" } },
  ]) {
    await fresh({ "jaguar-backtests-v1": [session("s1", challenge)] });
    await go("/backtest");
    const opened = await js(
      `const b=[...document.querySelectorAll("button")].find(x=>x.textContent.includes("Continue")); b?.click(); return !!b`,
    );
    await sleep(1500);
    if (!opened) bad.push(`${JSON.stringify(challenge)}: no Continue button`);
    else if (errors.length) bad.push(`${JSON.stringify(challenge)}: ${errors[0]}`);
    else if (await js(`return ${BROKEN}`)) bad.push(`${JSON.stringify(challenge)}: page broke`);
  }
  return bad.join("\n      ");
});

await check("Mirror compares trades closed in parts with holding to the full target", async () => {
  // Opened 3 hours ago at the made-up price then, target just above: the made-up
  // candles after entry reach it, so "holding everything" is decided.
  const trade = (id, hoursAgo, more = {}) => {
    const openedAt = Date.now() - hoursAgo * 36e5;
    const entry = fakePrice(openedAt);
    return {
      id,
      symbol: "BTCUSDT",
      side: "buy",
      size: 0.01,
      entry,
      exit: entry + 2,
      stopLoss: entry - 5000,
      initialStopLoss: entry - 5000,
      takeProfit: entry + 5,
      openedAt,
      closedAt: openedAt + 6e5,
      reason: "manual",
      fees: 0,
      pnl: 1,
      ...more,
    };
  };
  const inParts = trade("p1", 3, {
    reason: "stop-loss",
    startSize: 0.01,
    parts: [
      {
        price: 0,
        share: 0.5,
        done: { at: Date.now() - 3 * 36e5 + 3e5, price: 0, size: 0.005, pnl: 1, fee: 0 },
      },
    ],
  });
  await fresh({
    "jaguar-paper-v1": {
      startingBalance: 10000,
      balance: 10005,
      positions: [],
      pending: [],
      closed: [inParts, trade("t2", 4), trade("t3", 5), trade("t4", 6), trade("t5", 7)],
    },
  });
  await go("/mirror");
  if (!(await until(`document.body.innerText.includes("Parts or the full target?")`, 10000)))
    return "no parts card: " + (await js(`return document.body.innerText.slice(0, 200)`));
  return (await until(
    `document.body.innerText.includes("Holding everything to the target")`,
    15000,
  ))
    ? ""
    : "the comparison never showed: " +
        (await js(
          `return document.getElementById("parts-vs-full")?.closest("section")?.innerText.slice(0, 300)`,
        ));
});

await check("the journal table sorts, filters, adds columns and saves a setup grade", async () => {
  const trade = (id, symbol, pnl, hoursAgo) => ({
    id,
    symbol,
    side: "buy",
    size: 0.01,
    entry: 60000,
    exit: 60000 + pnl * 100,
    stopLoss: 59000,
    openedAt: Date.now() - hoursAgo * 36e5 - 6e5,
    closedAt: Date.now() - hoursAgo * 36e5,
    reason: "manual",
    fees: 0,
    pnl,
  });
  await fresh({
    "jaguar-paper-v1": {
      startingBalance: 10000,
      balance: 10010,
      positions: [],
      pending: [],
      closed: [trade("t1", "BTCUSDT", 25, 1), trade("t2", "ETHUSDT", -15, 2)],
    },
    // A damaged review must not break the table.
    "jaguar-journal-reviews-v1": { t2: { reasons: "junk", mistakes: null, note: 5 } },
  });
  await go("/journal");
  if (!(await until(`document.querySelector('[aria-label="Search trades"]')`)))
    return "no trade table: " + (await js(`return document.body.innerText.slice(0, 200)`));
  const rows = () =>
    js(
      `return [...document.querySelectorAll("tbody tr")].map(r=>r.innerText.replace(/\\s+/g," "))`,
    );
  if ((await rows()).length !== 2) return `expected 2 rows, saw ${(await rows()).length}`;
  await js(
    `[...document.querySelectorAll("thead button")].find(b=>b.textContent.startsWith("Result")).click()`,
  );
  await sleep(300);
  if (!(await rows())[0].includes("25")) return "sorting by result didn't put the win first";
  await js(
    `const s=document.querySelector('select[aria-label="Outcome"]'); const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set; set.call(s,"loss"); s.dispatchEvent(new Event("change",{bubbles:true}))`,
  );
  await sleep(300);
  const losses = await rows();
  if (losses.length !== 1 || !losses[0].includes("ETH")) return "the losses filter didn't work";
  await js(`[...document.querySelectorAll("button")].find(b=>b.textContent==="Clear").click()`);
  await js(
    `const box=[...document.querySelectorAll("details label")].find(l=>l.textContent.includes("Note")).querySelector("input"); box.click()`,
  );
  await sleep(300);
  if (
    !(await js(
      `return [...document.querySelectorAll("thead th")].some(t=>t.textContent.includes("Note"))`,
    ))
  )
    return "the Note column didn't appear";
  await js(
    `const s=document.querySelector('tbody select[aria-label="Setup grade"]'); const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set; set.call(s,"A+"); s.dispatchEvent(new Event("change",{bubbles:true}))`,
  );
  await sleep(300);
  const saved = await get("jaguar-journal-reviews-v1");
  if (!Object.values(saved ?? {}).some((r) => r?.setup === "A+"))
    return "the setup grade wasn't saved";
  if (!(await js(`return localStorage["jaguar-journal-columns"] ?? ""`)))
    return "the chosen columns weren't remembered";
  // Opening a trade shows its chart, and the replay runs.
  await go("/journal/t1");
  const replay = `[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Replay the trade"))`;
  if (!(await until(`${replay} && !${replay}.disabled`))) return "a trade's replay didn't load";
  await js(`${replay}.click()`);
  if (!(await until(`document.body.innerText.includes("After your exit")`)))
    return "the replay didn't run past the exit";
  return errors.length ? errors[0] : (await js(`return ${BROKEN}`)) ? "page broke" : "";
});

await check("the review rhythm starts a filled-in daily record", async () => {
  await fresh({
    "jaguar-paper-v1": {
      startingBalance: 10000,
      balance: 10025,
      positions: [],
      pending: [],
      closed: [
        {
          id: "r1",
          symbol: "BTCUSDT",
          side: "buy",
          size: 0.01,
          entry: 60000,
          exit: 62500,
          stopLoss: 59000,
          openedAt: Date.now() - 7e5,
          // A moment ago: minutes ago is yesterday when this runs just after midnight.
          closedAt: Date.now() - 1000,
          reason: "manual",
          fees: 0,
          pnl: 25,
        },
      ],
    },
    "jaguar-notes-v1": "junk",
  });
  await go("/dashboard");
  if (
    !(await until(
      `[...document.querySelectorAll("h2")].some(h=>h.textContent==="Your review rhythm")`,
    ))
  )
    return "no review rhythm card";
  const row = `[...document.querySelectorAll("li")].find(l=>l.textContent.includes("Daily record"))`;
  if (!(await js(`return ${row}?.textContent.includes("Due now")`)))
    return "the daily record wasn't due after trading";
  await js(`${row}.querySelector("button").click()`);
  if (!(await until(`location.pathname==="/notes"`))) return "Start didn't open Notes";
  await sleep(1200);
  if (!(await js(`return document.body.innerText.includes("Trades: 1")`)))
    return "the note wasn't filled in";
  return errors.length ? errors[0] : (await js(`return ${BROKEN}`)) ? "page broke" : "";
});

await check("plan step pictures show, and damaged ones are left out", async () => {
  // A 1×1 PNG, as Jaguar saves pictures (a data URL), next to damaged values.
  const png =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  await fresh({
    "jaguar-plans-v1": {
      plans: [
        {
          id: "p1",
          name: "Break and retest",
          steps: ["Mark the range", "Wait for the break", "Enter on the retest"],
          stepPictures: ["https://evil.example/x.png", png, 7],
        },
      ],
      activeId: "p1",
    },
  });
  await go("/plan");
  // The page opens on your plans: open this one.
  const card = `[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Break and retest"))`;
  await until(card);
  await js(`${card}.click()`);
  if (
    !(await until(
      `[...document.querySelectorAll("input")].some(i=>i.value==="Wait for the break")`,
    ))
  )
    return (
      "the plan's steps didn't show: " + (await js(`return document.body.innerText.slice(0, 200)`))
    );
  const imgs = await js(
    `return [...document.querySelectorAll("img")].map(i=>i.alt).filter(a=>a.startsWith("Step"))`,
  );
  if (imgs.join() !== "Step 2")
    return `expected only step 2's picture, saw: ${imgs.join() || "none"}`;
  if (await js(`return [...document.querySelectorAll("img")].some(i=>i.src.startsWith("http"))`))
    return "a web address was shown as a picture";
  return errors.length ? errors[0] : (await js(`return ${BROKEN}`)) ? "page broke" : "";
});

/** All the app's source, to find every saved key. */
function source(folder = "src") {
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .map((f) =>
      f.isDirectory()
        ? source(`${folder}/${f.name}`)
        : /\.tsx?$/.test(f.name)
          ? fs.readFileSync(`${folder}/${f.name}`, "utf8")
          : "",
    )
    .join("\n");
}

await send("Browser.close");
await sleep(500);
proc.kill();
try {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
} catch {
  // Windows still holds a file: the temp folder is cleaned up by the system.
}
console.log(failed ? `\n${failed} failed` : "\nAll good");
process.exit(failed ? 1 : 0);
