import { describe, expect, it } from "vitest";
import {
  affects,
  bigEventsSoon,
  countdown,
  currenciesFor,
  dayMood,
  eventGuide,
  expectation,
  nextBigEvent,
  parseCalendar,
  type CalendarEvent,
} from "./calendar";
import {
  decodeEntities,
  focusWords,
  headlineTags,
  marketWords,
  mentions,
  mergeHeadlines,
  parseRss,
  plainText,
} from "./headlines";

const H = 3_600_000;
const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: Math.random().toString(),
  title: "Thing",
  currency: "USD",
  at: 0,
  impact: "low",
  forecast: "",
  previous: "",
  ...over,
});

describe("parseCalendar", () => {
  it("reads the feed's rows, oldest first, and skips broken ones", () => {
    const out = parseCalendar([
      {
        title: "CPI m/m",
        country: "USD",
        date: "2026-12-10T08:30:00-05:00",
        impact: "High",
        forecast: "0.3%",
        previous: "0.2%",
      },
      {
        title: "OPEC Meetings",
        country: "All",
        date: "2026-11-29T06:15:00-05:00",
        impact: "Medium",
      },
      { title: "", country: "USD", date: "2026-12-10T08:30:00-05:00", impact: "High" },
      { title: "No date", country: "USD", impact: "High" },
    ]);
    expect(out.map((e) => e.title)).toEqual(["OPEC Meetings", "CPI m/m"]);
    expect(out[1]).toMatchObject({
      currency: "USD",
      impact: "high",
      forecast: "0.3%",
      previous: "0.2%",
    });
    expect(out[1].at).toBe(Date.UTC(2026, 11, 10, 13, 30));
    expect(out[0].currency).toBe("All");
  });
  it("survives a feed that isn't a list", () => {
    expect(parseCalendar({ error: "rate limited" })).toEqual([]);
    expect(parseCalendar(null)).toEqual([]);
  });
});

describe("which news matters for which market", () => {
  it("forex pairs care about both currencies", () => {
    expect(currenciesFor("EUR_USD")).toEqual(["EUR", "USD"]);
    expect(currenciesFor("GBPJPY")).toEqual(["GBP", "JPY"]);
  });
  it("crypto follows US news", () => {
    expect(currenciesFor("BTCUSDT")).toEqual(["USD"]);
  });
  it("world events matter for everyone", () => {
    expect(affects({ currency: "All" }, ["JPY"])).toBe(true);
    expect(affects({ currency: "EUR" }, ["USD"])).toBe(false);
  });
});

describe("next big event and the day's mood", () => {
  const events = [
    ev({ at: 1 * H, impact: "high", currency: "EUR", title: "ECB rate" }),
    ev({ at: 2 * H, impact: "medium" }),
    ev({ at: 3 * H, impact: "high", title: "Non-Farm Employment Change" }),
  ];
  it("finds the next high-impact event after now", () => {
    expect(nextBigEvent(events, 0)?.title).toBe("ECB rate");
    expect(nextBigEvent(events, 1.5 * H)?.title).toBe("Non-Farm Employment Change");
    expect(nextBigEvent(events, 4 * H)).toBeUndefined();
  });
  it("can look only at my markets", () => {
    expect(nextBigEvent(events, 0, ["USD"])?.title).toBe("Non-Farm Employment Change");
  });
  it("warns about big events coming up soon (and just after)", () => {
    expect(bigEventsSoon(events, 2.8 * H, ["USD"], 30 * 60_000).map((e) => e.title)).toEqual([
      "Non-Farm Employment Change",
    ]);
    expect(bigEventsSoon(events, 3 * H + 2 * 60_000, ["USD"], 30 * 60_000)).toHaveLength(1);
    expect(bigEventsSoon(events, 3 * H + 10 * 60_000, ["USD"], 30 * 60_000)).toHaveLength(0);
    expect(bigEventsSoon(events, 0, ["USD"], 30 * 60_000)).toHaveLength(0);
  });
  it("calls a day calm, some news, or busy", () => {
    expect(dayMood([ev({})]).label).toBe("Calm day");
    expect(dayMood([ev({ impact: "high" })]).label).toBe("Some big news");
    expect(dayMood([1, 2, 3].map(() => ev({ impact: "high" }))).label).toBe("Busy day");
  });
});

describe("countdown", () => {
  it("reads like a person would say it", () => {
    expect(countdown(0, 0)).toBe("now");
    expect(countdown(12 * 60_000, 0)).toBe("in 12 min");
    expect(countdown(2 * H + 5 * 60_000, 0)).toBe("in 2 h 5 min");
    expect(countdown(3 * H, 0)).toBe("in 3 h");
    expect(countdown(26 * H, 0)).toBe("in 1 d 2 h");
    expect(countdown(0, 35 * 60_000)).toBe("35 min ago");
  });
});

describe("plain-English guides", () => {
  it("explains the big reports", () => {
    expect(eventGuide({ title: "Non-Farm Employment Change", impact: "high" }).what).toMatch(
      /jobs/,
    );
    expect(eventGuide({ title: "CPI m/m", impact: "high" }).what).toMatch(/prices/);
    expect(eventGuide({ title: "Federal Funds Rate", impact: "high" }).what).toMatch(/Fed/);
    expect(eventGuide({ title: "ECB Main Refinancing Rate", impact: "high" }).what).toMatch(
      /interest rate/,
    );
    expect(eventGuide({ title: "ISM Manufacturing PMI", impact: "high" }).what).toMatch(/50/);
    expect(eventGuide({ title: "Unemployment Claims", impact: "medium" }).what).toMatch(
      /unemployment/,
    );
    expect(eventGuide({ title: "BOE Gov Bailey Speaks", impact: "high" }).what).toMatch(/speaks/);
  });
  it("still says something useful for reports it doesn't know", () => {
    expect(eventGuide({ title: "Something rare", impact: "high" }).why).toMatch(/jump/);
  });
  it("explains what's expected from the numbers", () => {
    expect(expectation({ forecast: "0.3%", previous: "0.2%" })).toMatch(/rise/);
    expect(expectation({ forecast: "180K", previous: "254K" })).toMatch(/fall/);
    expect(expectation({ forecast: "4.1%", previous: "4.1%" })).toMatch(/same/);
    expect(expectation({ forecast: "", previous: "0.2%" })).toBeNull();
  });
});

const RSS = `<?xml version="1.0"?><rss><channel><title>Feed</title>
<item>
  <title><![CDATA[BoE’s Greene warns &amp; hints at tightening]]></title>
  <link>https://www.fxstreet.com/news/boe-1</link>
  <pubDate>Thu, 03 Dec 2026 14:51:43 GMT</pubDate>
  <description><![CDATA[<p><img src="https://img.example/a.jpg"></p><p>Bank of England member speaks.</p>]]></description>
</item>
<item>
  <title>Bitcoin climbs &#x2019;fast&#x2019;</title>
  <link><![CDATA[https://cointelegraph.com/news/btc?utm=1]]></link>
  <pubDate>Thu, 03 Dec 2026 15:00:00 +0000</pubDate>
  <description>BTC is up.</description>
  <media:content url="https://img.example/b.jpg" medium="image"/>
</item>
<item><title>No link</title><pubDate>Thu, 03 Dec 2026 15:00:00 +0000</pubDate></item>
</channel></rss>`;

describe("headlines", () => {
  it("reads RSS items: title, link, time, summary and picture", () => {
    const items = parseRss(RSS, "Test", "forex");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: "BoE’s Greene warns & hints at tightening",
      url: "https://www.fxstreet.com/news/boe-1",
      summary: "Bank of England member speaks.",
      image: "https://img.example/a.jpg",
      at: Date.UTC(2026, 11, 3, 14, 51, 43),
    });
    expect(items[1].title).toBe("Bitcoin climbs ’fast’");
    expect(items[1].image).toBe("https://img.example/b.jpg");
  });
  it("decodes entities and strips tags", () => {
    expect(decodeEntities("a &amp; b &#8217; &#x2019; &hellip;")).toBe("a & b ’ ’ …");
    expect(plainText("<![CDATA[<b>Hi</b>   there]]>")).toBe("Hi there");
  });
  it("merges feeds newest first without repeats", () => {
    const items = parseRss(RSS, "Test", "forex");
    const merged = mergeHeadlines(items, [items[0]]);
    expect(merged.map((h) => h.title)).toEqual([items[1].title, items[0].title]);
  });
  it("matches headlines to markets by name", () => {
    expect(marketWords("BTCUSDT")).toEqual(["BTC", "USD"]);
    expect(marketWords("EUR_USD")).toEqual(["EUR", "USD"]);
    const [boe, btc] = parseRss(RSS, "Test", "forex");
    expect(mentions(btc, ["BTC"])).toBe(true);
    expect(mentions(boe, ["BTC"])).toBe(false);
    expect(mentions(boe, ["GBP"])).toBe(true); // "Bank of England"
    expect(mentions({ title: "Fed holds rates", summary: "" }, ["USD"])).toBe(true);
  });
});

describe("tagging headlines with markets", () => {
  it("finds every market a story is about, coins first", () => {
    expect(
      headlineTags({ title: "Bitcoin and Ethereum sink as the dollar jumps", summary: "" }),
    ).toEqual(["BTC", "ETH", "USD"]);
    expect(headlineTags({ title: "Gold hits a record", summary: "" })).toEqual(["XAU"]);
    expect(headlineTags({ title: "Nothing to see", summary: "" })).toEqual([]);
  });
  it("'why is it moving' looks for the market itself, not every dollar story", () => {
    expect(focusWords("BTCUSDT")).toEqual(["BTC"]);
    expect(focusWords("EUR_USD")).toEqual(["EUR", "USD"]);
    expect(mentions({ title: "Fed holds rates", summary: "" }, focusWords("BTCUSDT"))).toBe(false);
  });
});
