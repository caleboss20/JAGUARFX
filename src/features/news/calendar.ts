/**
 * The economic calendar: the scheduled reports and speeches that move prices
 * (inflation, jobs, interest rates...). Pure functions, no I/O.
 *
 * Data: ForexFactory's free weekly feed (fetched on our server, see
 * news-sources.ts), one row per event:
 *   { title, country: "USD", date: ISO with offset, impact: "High",
 *     forecast: "0.3%", previous: "0.2%" }
 *
 * What Jaguar adds on top (what the other calendars don't do for beginners):
 *   - eventGuide(): what this report is, why it moves prices, and what to do,
 *     in plain English
 *   - currenciesFor(): which events matter for the market you trade
 *   - nextBigEvent() / dayMood(): "Next big event in 2 h" and "busy day" at a glance
 */

export type Impact = "high" | "medium" | "low" | "holiday";

export type CalendarEvent = {
  id: string;
  title: string;
  /** Currency the report is about: "USD", "EUR"... ("All" for world events like OPEC). */
  currency: string;
  /** Milliseconds since 1970 (UTC). */
  at: number;
  impact: Impact;
  forecast: string;
  previous: string;
};

type RawEvent = {
  title?: unknown;
  country?: unknown;
  date?: unknown;
  impact?: unknown;
  forecast?: unknown;
  previous?: unknown;
};

const IMPACTS: Record<string, Impact> = {
  high: "high",
  medium: "medium",
  low: "low",
  holiday: "holiday",
  "non-economic": "low",
};

/** Turn the feed's rows into clean events, oldest first. Bad rows are skipped. */
export function parseCalendar(raw: unknown): CalendarEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: CalendarEvent[] = [];
  for (const r of raw as RawEvent[]) {
    const title = typeof r?.title === "string" ? r.title.trim() : "";
    const at = typeof r?.date === "string" ? Date.parse(r.date) : NaN;
    if (!title || !Number.isFinite(at)) continue;
    const code = typeof r.country === "string" && r.country ? r.country.toUpperCase() : "ALL";
    const currency = code === "ALL" ? "All" : code;
    const impact = IMPACTS[String(r.impact ?? "").toLowerCase()] ?? "low";
    out.push({
      id: `${currency}-${at}-${title}`,
      title,
      currency,
      at,
      impact,
      forecast: typeof r.forecast === "string" ? r.forecast : "",
      previous: typeof r.previous === "string" ? r.previous : "",
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The currencies whose news moves this market.
 *   EUR_USD -> EUR, USD.  BTCUSDT -> USD (crypto follows US data and the dollar).
 */
export function currenciesFor(symbol: string): string[] {
  const s = symbol.toUpperCase();
  if (s.includes("_")) return s.split("_").filter(Boolean);
  if (/^[A-Z]{6}$/.test(s) && !s.endsWith("USDT")) return [s.slice(0, 3), s.slice(3)];
  return ["USD"];
}

/** Does this event matter for these currencies? World events ("All") matter for everyone. */
export function affects(e: Pick<CalendarEvent, "currency">, currencies: string[]) {
  return e.currency === "All" || currencies.includes(e.currency);
}

/** The next high-impact event from now (optionally only for some currencies). */
export function nextBigEvent(
  events: CalendarEvent[],
  now: number,
  currencies?: string[],
): CalendarEvent | undefined {
  return events.find(
    (e) => e.impact === "high" && e.at >= now && (!currencies || affects(e, currencies)),
  );
}

/** High-impact events coming up within `withinMs` (for the warning on the Trade screen). */
export function bigEventsSoon(
  events: CalendarEvent[],
  now: number,
  currencies: string[],
  withinMs: number,
) {
  return events.filter(
    (e) =>
      e.impact === "high" &&
      e.at >= now - 5 * 60_000 &&
      e.at <= now + withinMs &&
      affects(e, currencies),
  );
}

/** How lively a day is likely to be, from its high-impact events. */
export function dayMood(events: CalendarEvent[]): {
  label: string;
  hint: string;
  level: 0 | 1 | 2;
} {
  const high = events.filter((e) => e.impact === "high").length;
  if (high === 0)
    return {
      label: "Calm day",
      hint: "No big reports today. Prices usually move normally.",
      level: 0,
    };
  if (high <= 2)
    return {
      label: "Some big news",
      hint: `${high} big report${high > 1 ? "s" : ""} today. Prices can jump around ${high > 1 ? "those times" : "that time"}.`,
      level: 1,
    };
  return {
    label: "Busy day",
    hint: `${high} big reports today. Expect sudden moves; trade smaller or wait them out.`,
    level: 2,
  };
}

/** "in 2 h 5 min", "in 12 min", "now", "35 min ago". */
export function countdown(at: number, now: number): string {
  const min = Math.round((at - now) / 60_000);
  if (Math.abs(min) < 1) return "now";
  const abs = Math.abs(min);
  const d = Math.floor(abs / 1440);
  const h = Math.floor((abs % 1440) / 60);
  const m = abs % 60;
  const text = d ? `${d} d ${h} h` : h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
  return min > 0 ? `in ${text}` : `${text} ago`;
}

export type EventGuide = {
  /** What the report is, in one or two plain sentences. */
  what: string;
  /** Why traders care: how it tends to move the currency. */
  why: string;
};

/**
 * Plain-English guide for the reports that move markets most. Matched on the
 * event title; the first rule that fits wins (so the specific ones come first).
 */
const GUIDES: { test: RegExp; guide: EventGuide }[] = [
  {
    test: /fomc|federal funds|fed chair|powell/i,
    guide: {
      what: "The US central bank (the Fed) sets or talks about US interest rates.",
      why: "The biggest event for the dollar, and it moves gold, stocks and crypto too. Higher rates (or hints of them) usually make the dollar stronger.",
    },
  },
  {
    test: /(rate|monetary policy) (statement|decision)|cash rate|official bank rate|main refinancing|policy rate|overnight rate|interest rate/i,
    guide: {
      what: "The country's central bank decides its interest rate.",
      why: "Higher rates usually make that currency stronger, lower rates weaker. The speech afterwards can move prices as much as the decision.",
    },
  },
  {
    test: /non-?farm|nfp/i,
    guide: {
      what: "How many jobs the US added last month (outside farming). Out on the first Friday of the month.",
      why: "One of the biggest movers of the dollar. More jobs than expected usually means a stronger dollar; fewer means weaker.",
    },
  },
  {
    test: /\bcpi\b|consumer price|inflation/i,
    guide: {
      what: "How fast everyday prices are rising (inflation).",
      why: "High inflation pushes the central bank to raise rates, which usually makes the currency stronger. A big surprise can move prices sharply in seconds.",
    },
  },
  {
    test: /\bppi\b|producer price/i,
    guide: {
      what: "How fast prices are rising for businesses (factory and wholesale prices).",
      why: "An early sign of where inflation is heading, so it can move the currency the same way inflation news does.",
    },
  },
  {
    test: /unemployment claims|jobless claims|claimant count/i,
    guide: {
      what: "How many people asked for unemployment money recently.",
      why: "More claims than expected hints the job market is getting weaker, which usually weakens the currency.",
    },
  },
  {
    test: /unemployment rate|employment change|adp|jolts|job openings/i,
    guide: {
      what: "A report on jobs: how many people are working or looking for work.",
      why: "A strong job market lets the central bank keep rates high, which usually supports the currency.",
    },
  },
  {
    test: /\bgdp\b|gross domestic/i,
    guide: {
      what: "How much the whole economy grew.",
      why: "Faster growth than expected usually makes the currency stronger; a shrinking economy weakens it.",
    },
  },
  {
    test: /pmi|ism /i,
    guide: {
      what: "A survey of business managers: are factories and services busier or quieter? Above 50 means growing.",
      why: "An early read on the economy. A surprise above or below 50 can move the currency.",
    },
  },
  {
    test: /retail sales/i,
    guide: {
      what: "How much people spent in shops last month.",
      why: "Shoppers drive much of the economy, so stronger spending usually helps the currency.",
    },
  },
  {
    test: /consumer (confidence|sentiment)|sentiment/i,
    guide: {
      what: "A survey of how confident people feel about the economy.",
      why: "Usually a smaller mover, but a big surprise can nudge the currency.",
    },
  },
  {
    test: /trade balance|current account/i,
    guide: {
      what: "The gap between what the country sells abroad and what it buys.",
      why: "Usually a smaller mover. Selling more abroad tends to support the currency.",
    },
  },
  {
    test: /speaks|testifies|press conference|hearing/i,
    guide: {
      what: "A central bank or government official speaks in public.",
      why: "Any hint about future interest rates can move the currency suddenly while they speak.",
    },
  },
  {
    test: /opec/i,
    guide: {
      what: "Oil-producing countries meet about how much oil to pump.",
      why: "Moves oil prices, and with them oil-linked currencies like CAD and NOK.",
    },
  },
  {
    test: /election|vote|referendum/i,
    guide: {
      what: "An election or public vote.",
      why: "Results can move the currency a lot, often when markets open after the vote.",
    },
  },
  {
    test: /holiday/i,
    guide: {
      what: "A bank holiday: that country's banks and markets are closed.",
      why: "Fewer traders means thinner, sometimes jumpy prices in that currency.",
    },
  },
];

const IMPACT_FALLBACK: Record<Impact, EventGuide> = {
  high: {
    what: "A big scheduled report.",
    why: "High-impact news can make prices jump suddenly. Many traders avoid opening trades just before it.",
  },
  medium: {
    what: "A scheduled report.",
    why: "Can move this currency a little, more if the number is a big surprise.",
  },
  low: {
    what: "A smaller scheduled report.",
    why: "Usually moves prices very little.",
  },
  holiday: {
    what: "A bank holiday: that country's banks and markets are closed.",
    why: "Fewer traders means thinner, sometimes jumpy prices in that currency.",
  },
};

export function eventGuide(e: Pick<CalendarEvent, "title" | "impact">): EventGuide {
  return GUIDES.find((g) => g.test.test(e.title))?.guide ?? IMPACT_FALLBACK[e.impact];
}

/** What a forecast vs previous comparison means, when both are numbers. */
export function expectation(e: Pick<CalendarEvent, "forecast" | "previous">): string | null {
  const num = (s: string) => {
    const m = s.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const f = num(e.forecast);
  const p = num(e.previous);
  if (!Number.isFinite(f) || !Number.isFinite(p)) return null;
  if (f > p) return `Expected to rise, from ${e.previous} to ${e.forecast}.`;
  if (f < p) return `Expected to fall, from ${e.previous} to ${e.forecast}.`;
  return `Expected to stay the same, at ${e.forecast}.`;
}

/** Country names for the currency codes, for people who don't know them yet. */
export const CURRENCY_NAMES: Record<string, string> = {
  USD: "United States",
  EUR: "Euro area",
  GBP: "United Kingdom",
  JPY: "Japan",
  AUD: "Australia",
  NZD: "New Zealand",
  CAD: "Canada",
  CHF: "Switzerland",
  CNY: "China",
  All: "Worldwide",
};

export const CURRENCY_FLAGS: Record<string, string> = {
  USD: "🇺🇸",
  EUR: "🇪🇺",
  GBP: "🇬🇧",
  JPY: "🇯🇵",
  AUD: "🇦🇺",
  NZD: "🇳🇿",
  CAD: "🇨🇦",
  CHF: "🇨🇭",
  CNY: "🇨🇳",
  All: "🌐",
};
