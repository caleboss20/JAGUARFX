"use client";
/**
 * News (/news): what's happening in the markets, and what's coming up that
 * could move prices. Built for beginners:
 *
 *   ┌ At a glance: the next big event (with a countdown), how busy today is,
 *   │              and the markets you trade
 *   ├ Calendar:    this week's reports by day. Tap one for what it is and why
 *   │              it moves prices, in plain English
 *   └ Headlines:   the latest crypto and forex news, newest first
 *
 * "Only my markets" keeps just the events and headlines that affect what you
 * trade (from your open, waiting and past trades).
 */
import {
  ChevronDown,
  CircleAlert,
  ExternalLink,
  Lightbulb,
  Newspaper,
  RefreshCw,
  TimerReset,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { useNow } from "@/features/plan/use-now";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  affects,
  countdown,
  currenciesFor,
  CURRENCY_FLAGS,
  CURRENCY_NAMES,
  dayMood,
  eventGuide,
  expectation,
  nextBigEvent,
  type CalendarEvent,
  type Impact,
} from "../calendar";
import { marketWords, mentions, type Headline } from "../headlines";
import { reloadHeadlines, useCalendar, useHeadlines } from "../use-news";

/** The markets you trade: open, waiting and recent trades (BTC if none yet). */
function useMyMarkets(): string[] {
  const { positions, pending, closed } = usePaperAccount();
  const list = [
    ...positions.map((p) => p.symbol),
    ...pending.map((o) => o.symbol),
    ...closed.slice(0, 30).map((t) => t.symbol),
  ];
  const unique = [...new Set(list)].filter((s) => marketInfo(s));
  return unique.length ? unique.slice(0, 6) : ["BTCUSDT"];
}

const dayKeyOf = (ms: number) => new Date(ms).toDateString();
const timeOf = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function NewsPage() {
  const now = useNow();
  const calendar = useCalendar();
  const markets = useMyMarkets();
  const currencies = [...new Set(markets.flatMap(currenciesFor))];
  const [tab, setTab] = useLocalPref<string>("jaguar-news-tab", "calendar");
  const [mine, setMine] = useLocalPref<boolean>("jaguar-news-mine", false);

  const todays = calendar.data.filter((e) => now && dayKeyOf(e.at) === dayKeyOf(now));
  const next = now ? nextBigEvent(calendar.data, now, mine ? currencies : undefined) : undefined;

  return (
    <div className="space-y-4">
      {/* ---- At a glance ---- */}
      <div className="grid gap-3 md:grid-cols-3">
        <NextEventCard event={next} now={now} loaded={calendar.loaded} />
        <TodayCard
          events={mine ? todays.filter((e) => affects(e, currencies)) : todays}
          loaded={calendar.loaded}
        />
        <MarketsCard markets={markets} currencies={currencies} mine={mine} setMine={setMine} />
      </div>

      {/* ---- Tabs ---- */}
      <div className="border-border bg-surface rounded-xl border">
        <div className="border-border flex flex-wrap items-center gap-1 border-b px-3 pt-2">
          {[
            { id: "calendar", label: "Economic calendar", icon: TimerReset },
            { id: "headlines", label: "Headlines", icon: Newspaper },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={cn(
                "-mb-px flex h-10 items-center gap-1.5 border-b-2 px-3 text-[13px] font-medium transition-colors",
                tab === t.id
                  ? "border-brand text-foreground"
                  : "text-muted hover:text-foreground border-transparent",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          ))}
        </div>
        {tab === "headlines" ? (
          <HeadlinesView markets={markets} mine={mine} now={now} />
        ) : (
          <CalendarView
            events={calendar.data}
            loaded={calendar.loaded}
            failed={calendar.failed}
            currencies={currencies}
            mine={mine}
            now={now}
          />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// At a glance
// ---------------------------------------------------------------------------

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-border bg-surface rounded-xl border p-4">
      <h2 className="text-muted text-[11px] font-semibold tracking-[0.08em] uppercase">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function NextEventCard({
  event,
  now,
  loaded,
}: {
  event: CalendarEvent | undefined;
  now: number;
  loaded: boolean;
}) {
  return (
    <Card title="Next big event">
      {!loaded || !now ? (
        <p className="text-muted text-[13px]">Loading the calendar…</p>
      ) : event ? (
        <>
          <p className="flex items-start gap-2 text-[15px] leading-snug font-semibold">
            <span aria-hidden>{CURRENCY_FLAGS[event.currency] ?? "🌐"}</span>
            <span>
              {event.title}{" "}
              <span className="text-muted text-[12px] font-normal">{event.currency}</span>
            </span>
          </p>
          <p className="mt-1 text-[13px]">
            <span className="text-brand-ink font-semibold">{countdown(event.at, now)}</span>
            <span className="text-muted">
              {" "}
              · {new Date(event.at).toLocaleDateString([], { weekday: "short" })} {timeOf(event.at)}
            </span>
          </p>
          <p className="text-muted mt-2 text-[12px] leading-relaxed">{eventGuide(event).why}</p>
        </>
      ) : (
        <p className="text-muted text-[13px]">No more big events this week. 🎉</p>
      )}
    </Card>
  );
}

function TodayCard({ events, loaded }: { events: CalendarEvent[]; loaded: boolean }) {
  const mood = dayMood(events);
  const count = (i: Impact) => events.filter((e) => e.impact === i).length;
  return (
    <Card title="Today">
      {!loaded ? (
        <p className="text-muted text-[13px]">Loading…</p>
      ) : (
        <>
          <p className="flex items-center gap-2 text-[15px] font-semibold">
            <ImpactBars impact={mood.level === 2 ? "high" : mood.level === 1 ? "medium" : "low"} />
            {mood.label}
          </p>
          <p className="text-muted mt-1 text-[12px] leading-relaxed">{mood.hint}</p>
          <p className="text-muted mt-2 text-[12px]">
            <b className="text-foreground">{count("high")}</b> big ·{" "}
            <b className="text-foreground">{count("medium")}</b> medium ·{" "}
            <b className="text-foreground">{count("low")}</b> small reports
          </p>
        </>
      )}
    </Card>
  );
}

function MarketsCard({
  markets,
  currencies,
  mine,
  setMine,
}: {
  markets: string[];
  currencies: string[];
  mine: boolean;
  setMine: (v: boolean) => void;
}) {
  return (
    <Card title="Your markets">
      <div className="flex flex-wrap gap-1.5">
        {markets.map((s) => (
          <span
            key={s}
            className="bg-foreground/[0.05] rounded-md px-2 py-0.5 text-[12px] font-medium"
          >
            {marketInfo(s)?.displayName ?? s}
          </span>
        ))}
      </div>
      <p className="text-muted mt-2 text-[12px]">
        News about {currencies.map((c) => CURRENCY_NAMES[c] ?? c).join(", ")} moves them.
      </p>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px] font-medium">
        <input
          type="checkbox"
          checked={mine}
          onChange={(e) => setMine(e.target.checked)}
          className="accent-brand size-4"
        />
        Only show news for my markets
      </label>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

/** 1, 2 or 3 small bars: how much this event can move prices. */
function ImpactBars({ impact }: { impact: Impact }) {
  const n = impact === "high" ? 3 : impact === "medium" ? 2 : impact === "low" ? 1 : 0;
  const label =
    impact === "high"
      ? "Big impact"
      : impact === "medium"
        ? "Medium impact"
        : impact === "low"
          ? "Small impact"
          : "Bank holiday";
  return (
    <span className="flex h-3.5 shrink-0 items-end gap-[2px]" title={label} aria-label={label}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn(
            "w-[4px] rounded-[1px]",
            i === 1 ? "h-[6px]" : i === 2 ? "h-[10px]" : "h-[14px]",
            i <= n
              ? n === 3
                ? "bg-brand"
                : n === 2
                  ? "bg-brand/60"
                  : "bg-foreground/35"
              : "bg-foreground/10",
          )}
        />
      ))}
    </span>
  );
}

const DAY_FILTERS = [
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "This week" },
];
const IMPACT_FILTERS = [
  { id: "all", label: "All" },
  { id: "medium", label: "Medium & big" },
  { id: "high", label: "Big only" },
];

function CalendarView({
  events,
  loaded,
  failed,
  currencies,
  mine,
  now,
}: {
  events: CalendarEvent[];
  loaded: boolean;
  failed: boolean;
  currencies: string[];
  mine: boolean;
  now: number;
}) {
  const [day, setDay] = useLocalPref<string>("jaguar-news-day", "today");
  const [impact, setImpact] = useLocalPref<string>("jaguar-news-impact", "medium");
  const [open, setOpen] = useState<string | null>(null);

  const today = now ? dayKeyOf(now) : "";
  const tomorrow = now ? dayKeyOf(now + 86_400_000) : "";
  const shown = events.filter(
    (e) =>
      (day === "week" || dayKeyOf(e.at) === (day === "today" ? today : tomorrow)) &&
      (impact === "all" || e.impact === "high" || (impact === "medium" && e.impact === "medium")) &&
      (!mine || affects(e, currencies)),
  );
  const nextId = now ? events.find((e) => e.at >= now && shown.includes(e))?.id : undefined;
  const days = [...new Set(shown.map((e) => dayKeyOf(e.at)))];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <Segmented options={DAY_FILTERS} value={day} onChange={setDay} />
        <Segmented options={IMPACT_FILTERS} value={impact} onChange={setImpact} />
        <span className="text-muted ml-auto text-[11.5px]">
          Times are in your time zone · tap an event to learn what it means
        </span>
      </div>

      {!loaded ? (
        <Empty>Loading the calendar…</Empty>
      ) : failed ? (
        <Empty>
          <CircleAlert className="mx-auto mb-1 size-5" />
          Couldn&apos;t load the calendar right now. It will try again in a few minutes.
        </Empty>
      ) : shown.length === 0 ? (
        <Empty>
          No {impact === "high" ? "big " : impact === "medium" ? "medium or big " : ""}events{" "}
          {day === "today" ? "today" : day === "tomorrow" ? "tomorrow" : "this week"}
          {mine ? " for your markets" : ""}. Try “All” or “This week”.
        </Empty>
      ) : (
        days.map((d) => (
          <div key={d}>
            <h3 className="bg-foreground/[0.025] border-border text-muted sticky top-0 border-y px-4 py-1.5 text-[11.5px] font-semibold">
              {new Date(d).toLocaleDateString([], {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              {d === today && <span className="text-brand-ink ml-2">Today</span>}
            </h3>
            <ul>
              {shown
                .filter((e) => dayKeyOf(e.at) === d)
                .map((e) => (
                  <EventRow
                    key={e.id}
                    event={e}
                    now={now}
                    isNext={e.id === nextId}
                    open={open === e.id}
                    onToggle={() => setOpen(open === e.id ? null : e.id)}
                  />
                ))}
            </ul>
          </div>
        ))
      )}
      <p className="text-muted border-border border-t px-4 py-2 text-[11px]">
        Calendar data: ForexFactory, refreshed every 15 minutes. Released results appear on the
        price chart the moment they come out.
      </p>
    </div>
  );
}

function EventRow({
  event: e,
  now,
  isNext,
  open,
  onToggle,
}: {
  event: CalendarEvent;
  now: number;
  isNext: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const past = now > 0 && e.at < now;
  const guide = eventGuide(e);
  const exp = expectation(e);
  return (
    <li className={cn("border-border/60 border-b last:border-b-0", isNext && "bg-brand/[0.06]")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          "hover:bg-foreground/[0.025] grid w-full grid-cols-[58px_22px_64px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-left transition-colors md:grid-cols-[58px_22px_64px_minmax(0,1fr)_90px_90px_20px]",
          past && "opacity-55",
        )}
      >
        <span className="tabular text-[12.5px] font-medium">{timeOf(e.at)}</span>
        <ImpactBars impact={e.impact} />
        <span className="flex items-center gap-1.5 text-[12px] font-semibold">
          <span aria-hidden>{CURRENCY_FLAGS[e.currency] ?? "🌐"}</span>
          {e.currency}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium">{e.title}</span>
          {isNext && now > 0 && (
            <span className="text-brand-ink text-[11px] font-semibold">
              Next up · {countdown(e.at, now)}
            </span>
          )}
          {past && <span className="text-muted text-[11px]">Already out</span>}
        </span>
        <Figure label="Expected" value={e.forecast} />
        <Figure label="Last time" value={e.previous} />
        <ChevronDown
          className={cn(
            "text-muted hidden size-4 transition-transform md:block",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="grid gap-3 px-4 pb-4 md:grid-cols-[58px_22px_64px_minmax(0,1fr)] md:gap-x-3">
          <div className="bg-foreground/[0.03] rounded-lg p-3 text-[12.5px] leading-relaxed md:col-start-4">
            <p>
              <b>What is it?</b> {guide.what}
            </p>
            <p className="mt-1.5">
              <b>Why it moves prices:</b> {guide.why}
            </p>
            {exp && (
              <p className="mt-1.5">
                <b>What&apos;s expected:</b> {exp} A result far from what&apos;s expected moves
                prices the most.
              </p>
            )}
            <p className="text-muted mt-1.5">
              {CURRENCY_NAMES[e.currency] ?? e.currency} ·{" "}
              {new Date(e.at).toLocaleString([], {
                weekday: "long",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            {e.impact === "high" && (
              <p className="border-brand/30 bg-brand/[0.07] mt-2.5 flex gap-2 rounded-md border p-2">
                <Lightbulb className="text-brand-ink mt-0.5 size-4 shrink-0" />
                <span>
                  Prices can jump suddenly around this time, and stop losses can fill at a worse
                  price. Many traders don&apos;t open new trades in the 15 minutes before and after.
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span className="hidden text-right md:block">
      <span className="text-muted block text-[10.5px]">{label}</span>
      <span className="tabular text-[12.5px] font-medium">{value || "—"}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Headlines
// ---------------------------------------------------------------------------

const TOPICS = [
  { id: "all", label: "All" },
  { id: "crypto", label: "Crypto" },
  { id: "forex", label: "Forex" },
];

function HeadlinesView({ markets, mine, now }: { markets: string[]; mine: boolean; now: number }) {
  const feed = useHeadlines();
  const [topic, setTopic] = useLocalPref<string>("jaguar-news-topic", "all");
  const [refreshing, setRefreshing] = useState(false);
  const words = [...new Set(markets.flatMap(marketWords))];
  const shown = feed.data.filter(
    (h) => (topic === "all" || h.topic === topic) && (!mine || mentions(h, words)),
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <Segmented options={TOPICS} value={topic} onChange={setTopic} />
        <button
          type="button"
          onClick={async () => {
            setRefreshing(true);
            await reloadHeadlines();
            setRefreshing(false);
          }}
          className="text-muted hover:text-foreground ml-auto flex items-center gap-1.5 text-[12px]"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} /> Refresh
        </button>
      </div>
      {!feed.loaded ? (
        <Empty>Loading headlines…</Empty>
      ) : feed.failed ? (
        <Empty>
          <CircleAlert className="mx-auto mb-1 size-5" />
          Couldn&apos;t load headlines right now. Try Refresh in a minute.
        </Empty>
      ) : shown.length === 0 ? (
        <Empty>
          No headlines {mine ? "about your markets " : ""}right now
          {mine ? ". Untick “Only show news for my markets” to see everything." : "."}
        </Empty>
      ) : (
        <ul className="divide-border/60 divide-y">
          {shown.map((h) => (
            <HeadlineRow key={h.id} h={h} now={now} tags={words.filter((w) => mentions(h, [w]))} />
          ))}
        </ul>
      )}
      <p className="text-muted border-border border-t px-4 py-2 text-[11px]">
        Headlines: Cointelegraph (crypto) and FXStreet (forex). Stories open on their website.
      </p>
    </div>
  );
}

function HeadlineRow({ h, now, tags }: { h: Headline; now: number; tags: string[] }) {
  return (
    <li>
      <a
        href={h.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group hover:bg-foreground/[0.025] flex gap-4 px-4 py-3 transition-colors"
      >
        {h.image ? (
          // External news pictures: a plain <img> (no image proxy needed), loaded lazily.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={h.image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="bg-foreground/5 h-[68px] w-[104px] shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span className="bg-foreground/5 text-muted grid h-[68px] w-[104px] shrink-0 place-items-center rounded-lg">
            <Newspaper className="size-5" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-1.5 text-[13.5px] leading-snug font-semibold group-hover:underline">
            {h.title}
            <ExternalLink className="text-muted mt-0.5 size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
          </span>
          {h.summary && (
            <span className="text-muted mt-1 line-clamp-2 block text-[12.5px] leading-relaxed">
              {h.summary}
            </span>
          )}
          <span className="text-muted mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span className="text-foreground/80 font-medium">{h.source}</span>
            <span>·</span>
            <span>{now ? countdown(h.at, now) : ""}</span>
            <span className="bg-foreground/[0.05] rounded px-1.5 py-px capitalize">{h.topic}</span>
            {tags.map((t) => (
              <span
                key={t}
                className="bg-brand/10 text-brand-ink rounded px-1.5 py-px font-semibold"
              >
                {t}
              </span>
            ))}
          </span>
        </span>
      </a>
    </li>
  );
}

// ---------------------------------------------------------------------------

function Segmented({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="bg-foreground/[0.05] flex rounded-lg p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={cn(
            "h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors",
            value === o.id
              ? "bg-surface text-foreground shadow-sm"
              : "text-muted hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-muted px-4 py-12 text-center text-[13px]">{children}</div>;
}
