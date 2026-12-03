"use client";
/**
 * News (/news), laid out like TradingView's watchlist pages (big headings,
 * clean tables, grouped rows) with Jaguar's own extras for beginners:
 *
 *   Overview   coming up (big reports) · latest headlines · your markets · news mix
 *   Headlines  Time | Markets | Headline | Provider   (All / Crypto / Forex / My markets)
 *   Calendar   grouped by day; tap a report for what it is and why it moves prices
 *   Markets    live prices grouped Crypto / Forex; tap one for "Why is it moving?"
 *              (the headlines about it, right there)
 */
import { ChevronDown, CircleAlert, Lightbulb, RefreshCw, X, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatQuote } from "@/lib/format";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { useLiveTick } from "@/features/market/live-store";
import { MARKETS, marketInfo, type MarketInfo } from "@/features/market/symbols";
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
import { focusWords, headlineTags, marketWords, mentions, type Headline } from "../headlines";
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
/** "10 minutes ago", "2 days ago", "Nov 12": like TradingView's time column. */
function ago(ms: number, now: number) {
  if (!now) return "";
  const min = Math.max(0, Math.round((now - ms) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  if (d < 8) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(ms).toLocaleDateString([], { month: "short", day: "numeric" });
}

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "headlines", label: "Headlines" },
  { id: "calendar", label: "Calendar" },
  { id: "markets", label: "Markets" },
];

export function NewsPage() {
  const now = useNow();
  const calendar = useCalendar();
  const feed = useHeadlines();
  const myMarkets = useMyMarkets();
  const [tab, setTab] = useLocalPref<string>("jaguar-news-tab2", "overview");
  // "Why is it moving?": a market picked in the Markets table.
  const [focus, setFocus] = useState<string | null>(null);

  return (
    <div className="border-border bg-surface rounded-2xl border px-6 pt-6 pb-8 md:px-10">
      {/* ---- Underline tabs (TradingView style) ---- */}
      <div className="border-border/70 flex gap-7 border-b">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={cn(
              "-mb-px border-b-[3px] pb-2.5 text-[15px] font-semibold transition-colors",
              tab === t.id
                ? "border-foreground text-foreground"
                : "text-muted hover:text-foreground border-transparent",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
          <NextUpStrip events={calendar.data} now={now} loaded={calendar.loaded} />
          <Section
            title="Latest headlines"
            action={{ label: "All headlines", onClick: () => setTab("headlines") }}
          >
            <HeadlinesTable items={feed.data.slice(0, 6)} now={now} state={feed} />
          </Section>
          <Section
            title="Coming up"
            action={{ label: "Full calendar", onClick: () => setTab("calendar") }}
          >
            <ComingUp events={calendar.data} now={now} loaded={calendar.loaded} />
          </Section>
          <Section
            title="Your markets"
            action={{ label: "All markets", onClick: () => setTab("markets") }}
          >
            <MarketsTable
              markets={myMarkets.map((s) => marketInfo(s)!).filter(Boolean)}
              headlines={feed.data}
              onPick={(s) => {
                setFocus(s);
                setTab("markets");
              }}
            />
          </Section>
          <Section title="What the news is about">
            <NewsMix headlines={feed.data} events={calendar.data} now={now} />
          </Section>
        </>
      )}

      {tab === "headlines" && (
        <Section title="Latest headlines">
          <HeadlinesTab feed={feed} now={now} myMarkets={myMarkets} />
        </Section>
      )}

      {tab === "calendar" && (
        <Section title="Economic calendar">
          <CalendarTab
            events={calendar.data}
            loaded={calendar.loaded}
            failed={calendar.failed}
            myMarkets={myMarkets}
            now={now}
          />
        </Section>
      )}

      {tab === "markets" && (
        <Section title="Markets">
          {focus && (
            <WhyMoving
              symbol={focus}
              headlines={feed.data}
              now={now}
              onClose={() => setFocus(null)}
            />
          )}
          {(["crypto", "forex"] as const).map((kind) => (
            <MarketsTable
              key={kind}
              group={kind === "crypto" ? "Crypto" : "Forex"}
              markets={MARKETS.filter((m) => m.kind === kind)}
              headlines={feed.data}
              selected={focus}
              onPick={setFocus}
            />
          ))}
        </Section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Layout pieces
// ---------------------------------------------------------------------------

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; onClick: () => void };
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-[26px] leading-tight font-bold tracking-tight">{title}</h2>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="text-muted hover:text-foreground text-[13px] font-medium"
          >
            {action.label} ›
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function Pills({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={cn(
            "h-9 rounded-lg px-3.5 text-[14px] transition-colors",
            value === o.id
              ? "bg-foreground/[0.07] text-foreground font-semibold"
              : "text-foreground/80 hover:bg-foreground/[0.04]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const th = "text-muted py-3 text-left text-[13.5px] font-normal";

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-muted border-border/70 border-y px-4 py-12 text-center text-[14px]">
      {children}
    </div>
  );
}

/** Round icons for the markets a headline is about: coin logos and country flags. */
function TagIcons({ tags }: { tags: string[] }) {
  return (
    <span className="flex -space-x-1.5">
      {tags.map((t) =>
        CURRENCY_FLAGS[t] ? (
          <span
            key={t}
            title={CURRENCY_NAMES[t] ?? t}
            className="bg-surface ring-surface grid size-6 place-items-center rounded-full text-[14px] leading-none ring-2"
          >
            {CURRENCY_FLAGS[t]}
          </span>
        ) : t === "XAU" ? (
          <span
            key={t}
            title="Gold"
            className="ring-surface grid size-6 place-items-center rounded-full bg-[#a16207] text-[8px] font-bold text-white ring-2"
          >
            AU
          </span>
        ) : (
          <span key={t} title={t} className="ring-surface rounded-full ring-2">
            <CoinBadge symbol={`${t}USDT`} className="size-6" />
          </span>
        ),
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Overview pieces
// ---------------------------------------------------------------------------

/** One line at the top: the next big report and how busy today is. */
function NextUpStrip({
  events,
  now,
  loaded,
}: {
  events: CalendarEvent[];
  now: number;
  loaded: boolean;
}) {
  if (!loaded || !now) return <div className="mt-6 h-[52px]" />;
  const next = nextBigEvent(events, now);
  const mood = dayMood(events.filter((e) => dayKeyOf(e.at) === dayKeyOf(now)));
  return (
    <div className="bg-foreground/[0.03] mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl px-5 py-3.5 text-[14px]">
      <span className="flex items-center gap-2">
        <ImpactBars impact={mood.level === 2 ? "high" : mood.level === 1 ? "medium" : "low"} />
        <b>{mood.label}</b>
        <span className="text-muted hidden lg:inline">{mood.hint}</span>
      </span>
      {next && (
        <span className="flex items-center gap-2 md:ml-auto">
          <Zap className="text-brand-ink size-4" />
          Next big report:
          <span aria-hidden>{CURRENCY_FLAGS[next.currency] ?? "🌐"}</span>
          <b>{next.title}</b>
          <span className="text-brand-ink font-semibold">{countdown(next.at, now)}</span>
        </span>
      )}
    </div>
  );
}

function ComingUp({
  events,
  now,
  loaded,
}: {
  events: CalendarEvent[];
  now: number;
  loaded: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!loaded || !now) return <Empty>Loading the calendar…</Empty>;
  const next = events.filter((e) => e.at >= now && e.impact !== "low").slice(0, 6);
  if (!next.length) return <Empty>No more medium or big reports this week.</Empty>;
  return (
    <EventTable
      events={next}
      now={now}
      open={open}
      onToggle={(id) => setOpen(open === id ? null : id)}
      showDay
    />
  );
}

/** Two donuts: which markets today's headlines are about, and whose reports fill this week. */
function NewsMix({
  headlines,
  events,
  now,
}: {
  headlines: Headline[];
  events: CalendarEvent[];
  now: number;
}) {
  const tagCounts = new Map<string, number>();
  for (const h of headlines)
    for (const t of headlineTags(h)) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  const upcoming = events.filter((e) => !now || e.at >= now);
  const curCounts = new Map<string, number>();
  for (const e of upcoming) curCounts.set(e.currency, (curCounts.get(e.currency) ?? 0) + 1);
  return (
    <div className="grid gap-10 md:grid-cols-2">
      <Donut
        title="Headlines by market"
        caption={`${headlines.length} stories`}
        slices={top(tagCounts, 6)}
      />
      <Donut
        title="Reports still to come this week"
        caption={`${upcoming.length} reports`}
        slices={top(curCounts, 6).map((s) => ({
          ...s,
          label: `${CURRENCY_FLAGS[s.label] ?? ""} ${s.label}`,
        }))}
      />
    </div>
  );
}

function top(counts: Map<string, number>, n: number) {
  const all = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const head = all.slice(0, n).map(([label, value]) => ({ label, value }));
  const rest = all.slice(n).reduce((s, [, v]) => s + v, 0);
  return rest ? [...head, { label: "Other", value: rest }] : head;
}

// Neutral, distinct colours for chart slices (not the profit/loss green and red).
const SLICE_COLORS = ["#ffa31a", "#3b82f6", "#22c3dd", "#a78bfa", "#f97316", "#64748b", "#cbd5e1"];

function Donut({
  title,
  caption,
  slices,
}: {
  title: string;
  caption: string;
  slices: { label: string; value: number }[];
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <figure className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-center">
      <svg
        viewBox="0 0 200 200"
        className="size-[200px] shrink-0 -rotate-90"
        role="img"
        aria-label={title}
      >
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--color-border)" strokeWidth="26" />
        {total > 0 &&
          slices.map((s, i) => {
            const len = (s.value / total) * C;
            const el = (
              <circle
                key={s.label}
                cx="100"
                cy="100"
                r={R}
                fill="none"
                stroke={SLICE_COLORS[i % SLICE_COLORS.length]}
                strokeWidth="26"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
        <text
          x="100"
          y="100"
          textAnchor="middle"
          dominantBaseline="central"
          transform="rotate(90 100 100)"
          className="fill-foreground text-[15px] font-semibold"
        >
          {caption}
        </text>
      </svg>
      <figcaption className="min-w-[180px]">
        <p className="mb-2 text-[15px] font-semibold">{title}</p>
        {total === 0 ? (
          <p className="text-muted text-[13px]">Nothing yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {slices.map((s, i) => (
              <li key={s.label} className="flex items-center gap-2 text-[13.5px]">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: SLICE_COLORS[i % SLICE_COLORS.length] }}
                />
                <span className="flex-1">{s.label}</span>
                <span className="text-muted tabular">{Math.round((s.value / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        )}
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Headlines
// ---------------------------------------------------------------------------

const TOPICS = [
  { id: "all", label: "All" },
  { id: "crypto", label: "Crypto" },
  { id: "forex", label: "Forex" },
  { id: "mine", label: "My markets" },
];

function HeadlinesTab({
  feed,
  now,
  myMarkets,
}: {
  feed: { data: Headline[]; loaded: boolean; failed: boolean };
  now: number;
  myMarkets: string[];
}) {
  const [topic, setTopic] = useLocalPref<string>("jaguar-news-topic", "all");
  const [refreshing, setRefreshing] = useState(false);
  const words = [...new Set(myMarkets.flatMap(marketWords))];
  const shown = feed.data.filter((h) =>
    topic === "mine" ? mentions(h, words) : topic === "all" || h.topic === topic,
  );
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <Pills options={TOPICS} value={topic} onChange={setTopic} />
        <button
          type="button"
          onClick={async () => {
            setRefreshing(true);
            await reloadHeadlines();
            setRefreshing(false);
          }}
          className="text-muted hover:text-foreground ml-auto flex items-center gap-1.5 text-[13px]"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} /> Refresh
        </button>
      </div>
      <HeadlinesTable items={shown} now={now} state={feed} />
      <p className="text-muted mt-3 text-[12px]">
        From Cointelegraph (crypto) and FXStreet (forex), refreshed every 5 minutes. Stories open on
        their website. ⚡ = out in the last 30 minutes.
      </p>
    </>
  );
}

/** Time | Markets | Headline | Provider, like TradingView's news table. */
function HeadlinesTable({
  items,
  now,
  state,
}: {
  items: Headline[];
  now: number;
  state: { loaded: boolean; failed: boolean };
}) {
  if (!state.loaded) return <Empty>Loading headlines…</Empty>;
  if (state.failed)
    return (
      <Empty>
        <CircleAlert className="mx-auto mb-1 size-5" />
        Couldn&apos;t load headlines right now. Try again in a minute.
      </Empty>
    );
  if (!items.length) return <Empty>No headlines here right now.</Empty>;
  return (
    <table className="w-full table-fixed">
      <thead className="border-border/70 border-b">
        <tr>
          <th className={cn(th, "w-[150px] pl-1")}>Time</th>
          <th className={cn(th, "w-[110px]")}>Markets</th>
          <th className={th}>Headline</th>
          <th className={cn(th, "hidden w-[130px] pr-1 text-right md:table-cell")}>Provider</th>
        </tr>
      </thead>
      <tbody>
        {items.map((h) => {
          const fresh = now > 0 && now - h.at < 30 * 60_000;
          return (
            <tr key={h.id} className="border-border/60 hover:bg-foreground/[0.025] group border-b">
              <td className="text-muted py-4 pl-1 align-top text-[14px] whitespace-nowrap">
                {ago(h.at, now)}
              </td>
              <td className="py-4 align-top">
                <TagIcons tags={headlineTags(h)} />
              </td>
              <td className="py-4 align-top">
                <a
                  href={h.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={h.summary}
                  className="flex items-start gap-2 text-[15px] leading-snug group-hover:underline"
                >
                  {fresh && (
                    <span
                      className="bg-brand/15 grid size-6 shrink-0 place-items-center rounded-md"
                      title="Out in the last 30 minutes"
                    >
                      <Zap className="text-brand-ink size-3.5" />
                    </span>
                  )}
                  <span className="line-clamp-2">{h.title}</span>
                </a>
              </td>
              <td className="text-muted hidden py-4 pr-1 text-right align-top text-[14px] md:table-cell">
                {h.source}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

/** 1, 2 or 3 bars: how much this report can move prices. */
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
  { id: "all", label: "All reports" },
  { id: "medium", label: "Medium & big" },
  { id: "high", label: "Big only" },
];

function CalendarTab({
  events,
  loaded,
  failed,
  myMarkets,
  now,
}: {
  events: CalendarEvent[];
  loaded: boolean;
  failed: boolean;
  myMarkets: string[];
  now: number;
}) {
  const [day, setDay] = useLocalPref<string>("jaguar-news-day", "today");
  const [impact, setImpact] = useLocalPref<string>("jaguar-news-impact", "medium");
  const [mine, setMine] = useLocalPref<boolean>("jaguar-news-mine", false);
  const [open, setOpen] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const currencies = [...new Set(myMarkets.flatMap(currenciesFor))];

  const today = now ? dayKeyOf(now) : "";
  const tomorrow = now ? dayKeyOf(now + 86_400_000) : "";
  const shown = events.filter(
    (e) =>
      (day === "week" || dayKeyOf(e.at) === (day === "today" ? today : tomorrow)) &&
      (impact === "all" || e.impact === "high" || (impact === "medium" && e.impact === "medium")) &&
      (!mine || affects(e, currencies)),
  );
  const days = [...new Set(shown.map((e) => dayKeyOf(e.at)))];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Pills options={DAY_FILTERS} value={day} onChange={setDay} />
        <span className="bg-border hidden h-6 w-px sm:block" />
        <Pills options={IMPACT_FILTERS} value={impact} onChange={setImpact} />
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-[13.5px]">
          <input
            type="checkbox"
            checked={mine}
            onChange={(e) => setMine(e.target.checked)}
            className="accent-brand size-4"
          />
          Only {currencies.join(" & ")} (my markets)
        </label>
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
          Nothing here {day === "today" ? "today" : day === "tomorrow" ? "tomorrow" : "this week"}
          {mine ? " for your markets" : ""}. Try “All reports” or “This week”.
        </Empty>
      ) : (
        <div className="border-border/70 border-t">
          {days.map((d) => {
            const isCollapsed = collapsed.includes(d);
            const list = shown.filter((e) => dayKeyOf(e.at) === d);
            return (
              <div key={d}>
                {/* Group header, like TradingView's INDICES / STOCKS rows */}
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed(isCollapsed ? collapsed.filter((x) => x !== d) : [...collapsed, d])
                  }
                  className="bg-foreground/[0.035] border-border/60 flex w-full items-center gap-3 border-b px-3 py-3 text-left text-[13.5px] font-semibold tracking-wide uppercase"
                >
                  <ChevronDown
                    className={cn("size-4 transition-transform", isCollapsed && "-rotate-90")}
                  />
                  {new Date(d).toLocaleDateString([], {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                  })}
                  {d === today && <span className="text-brand-ink normal-case">· Today</span>}
                  <span className="text-muted ml-auto font-normal normal-case">
                    {list.length} report{list.length === 1 ? "" : "s"}
                  </span>
                </button>
                {!isCollapsed && (
                  <EventTable
                    events={list}
                    now={now}
                    open={open}
                    onToggle={(id) => setOpen(open === id ? null : id)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-muted mt-3 text-[12px]">
        Times are in your time zone. Data: ForexFactory, refreshed every 15 minutes. The result of a
        report shows on the price chart the moment it comes out.
      </p>
    </>
  );
}

function EventTable({
  events,
  now,
  open,
  onToggle,
  showDay,
}: {
  events: CalendarEvent[];
  now: number;
  open: string | null;
  onToggle: (id: string) => void;
  showDay?: boolean;
}) {
  const nextId = now ? events.find((e) => e.at >= now)?.id : undefined;
  return (
    <table className="w-full table-fixed">
      <thead className="border-border/70 border-b">
        <tr>
          <th className={cn(th, showDay ? "w-[150px] pl-3" : "w-[96px] pl-3")}>Time</th>
          <th className={cn(th, "w-[92px]")}>Currency</th>
          <th className={cn(th, "w-[72px]")}>Impact</th>
          <th className={th}>Report</th>
          <th className={cn(th, "hidden w-[110px] text-right md:table-cell")}>Expected</th>
          <th className={cn(th, "hidden w-[110px] pr-3 text-right md:table-cell")}>Last time</th>
        </tr>
      </thead>
      <tbody>
        {events.map((e) => {
          const past = now > 0 && e.at < now;
          const isOpen = open === e.id;
          const guide = eventGuide(e);
          const exp = expectation(e);
          return [
            <tr
              key={e.id}
              onClick={() => onToggle(e.id)}
              className={cn(
                "border-border/60 hover:bg-foreground/[0.025] cursor-pointer border-b",
                e.id === nextId && "bg-brand/[0.06]",
                past && "opacity-55",
              )}
            >
              <td className="py-3.5 pl-3 text-[14px] whitespace-nowrap">
                {showDay && (
                  <span className="text-muted">
                    {new Date(e.at).toLocaleDateString([], { weekday: "short" })}{" "}
                  </span>
                )}
                <span className="tabular font-medium">{timeOf(e.at)}</span>
              </td>
              <td className="py-3.5 text-[14px] font-semibold">
                <span className="mr-1.5" aria-hidden>
                  {CURRENCY_FLAGS[e.currency] ?? "🌐"}
                </span>
                {e.currency}
              </td>
              <td className="py-3.5">
                <ImpactBars impact={e.impact} />
              </td>
              <td className="py-3.5 text-[15px]">
                <span className="flex items-center gap-2">
                  <span className="truncate">{e.title}</span>
                  {e.id === nextId && now > 0 && (
                    <span className="bg-brand/15 text-brand-ink shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-semibold">
                      {countdown(e.at, now)}
                    </span>
                  )}
                  <ChevronDown
                    className={cn(
                      "text-muted ml-auto size-4 shrink-0 transition-transform",
                      isOpen && "rotate-180",
                    )}
                  />
                </span>
              </td>
              <td className="tabular hidden py-3.5 text-right text-[14px] md:table-cell">
                {e.forecast || "—"}
              </td>
              <td className="tabular text-muted hidden py-3.5 pr-3 text-right text-[14px] md:table-cell">
                {e.previous || "—"}
              </td>
            </tr>,
            isOpen && (
              <tr key={`${e.id}-guide`} className="border-border/60 border-b">
                <td colSpan={6} className="px-3 pt-1 pb-4">
                  <div className="bg-foreground/[0.03] max-w-3xl rounded-xl p-4 text-[14px] leading-relaxed">
                    <p>
                      <b>What is it?</b> {guide.what}
                    </p>
                    <p className="mt-1.5">
                      <b>Why it moves prices:</b> {guide.why}
                    </p>
                    {exp && (
                      <p className="mt-1.5">
                        <b>What&apos;s expected:</b> {exp} A result far from what&apos;s expected
                        moves prices the most.
                      </p>
                    )}
                    {e.impact === "high" && (
                      <p className="border-brand/30 bg-brand/[0.07] mt-3 flex gap-2 rounded-lg border p-2.5">
                        <Lightbulb className="text-brand-ink mt-0.5 size-4 shrink-0" />
                        <span>
                          Prices can jump suddenly around this time, and stop losses can fill at a
                          worse price. Many traders don&apos;t open new trades in the 15 minutes
                          before and after.
                        </span>
                      </p>
                    )}
                  </div>
                </td>
              </tr>
            ),
          ];
        })}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// Markets
// ---------------------------------------------------------------------------

function MarketsTable({
  group,
  markets,
  headlines,
  selected,
  onPick,
}: {
  group?: string;
  markets: MarketInfo[];
  headlines: Headline[];
  selected?: string | null;
  onPick: (symbol: string) => void;
}) {
  return (
    <table className="mb-6 w-full table-fixed">
      <thead className="border-border/70 border-b">
        <tr>
          <th className={cn(th, "pl-3")}>Market</th>
          <th className={cn(th, "w-[140px] text-right")}>Last</th>
          <th className={cn(th, "w-[110px] text-right")}>Chg% (24h)</th>
          <th className={cn(th, "hidden w-[130px] text-right md:table-cell")}>Chg</th>
          <th className={cn(th, "hidden w-[150px] pr-3 text-right lg:table-cell")}>In the news</th>
        </tr>
      </thead>
      <tbody>
        {group && (
          <tr className="bg-foreground/[0.035] border-border/60 border-b">
            <td
              colSpan={5}
              className="px-3 py-3 text-[13.5px] font-semibold tracking-wide uppercase"
            >
              {group}
            </td>
          </tr>
        )}
        {markets.map((m) => (
          <MarketRow
            key={m.symbol}
            m={m}
            stories={headlines.filter((h) => mentions(h, focusWords(m.symbol))).length}
            selected={selected === m.symbol}
            onPick={() => onPick(m.symbol)}
          />
        ))}
      </tbody>
    </table>
  );
}

function MarketRow({
  m,
  stories,
  selected,
  onPick,
}: {
  m: MarketInfo;
  stories: number;
  selected: boolean;
  onPick: () => void;
}) {
  const tick = useLiveTick(m.symbol);
  const pct = tick?.changePercent24h;
  const chg = tick && pct !== undefined ? tick.price - tick.price / (1 + pct / 100) : undefined;
  const tone = pct === undefined ? "" : pct >= 0 ? "text-profit" : "text-loss";
  const [base] = m.displayName.split("/");
  return (
    <tr
      onClick={onPick}
      className={cn(
        "border-border/60 hover:bg-foreground/[0.025] cursor-pointer border-b",
        selected && "bg-brand/[0.07]",
      )}
      title="See why it's moving"
    >
      <td className="py-3.5 pl-3">
        <span className="flex items-center gap-3">
          <CoinBadge symbol={m.symbol} className="size-8" />
          <span className="bg-foreground/[0.06] rounded-md px-2 py-1 text-[13px] font-bold">
            {m.displayName.replace("/", "")}
          </span>
          <span className="truncate text-[15px]">{m.name}</span>
        </span>
      </td>
      <td className="tabular py-3.5 text-right text-[15px]">
        {tick ? formatQuote(tick.price) : "—"}
        <span className="text-muted ml-1 text-[11px]">
          {m.kind === "crypto" ? "USD" : base === "XAU" ? "USD" : m.displayName.split("/")[1]}
        </span>
      </td>
      <td className={cn("tabular py-3.5 text-right text-[15px]", tone)}>
        {pct === undefined ? "—" : `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}%`}
      </td>
      <td className={cn("tabular hidden py-3.5 text-right text-[15px] md:table-cell", tone)}>
        {chg === undefined ? "—" : `${chg >= 0 ? "+" : "−"}${formatQuote(Math.abs(chg))}`}
      </td>
      <td className="hidden py-3.5 pr-3 text-right text-[14px] lg:table-cell">
        {stories ? (
          <span className="text-brand-ink font-semibold">
            {stories} stor{stories === 1 ? "y" : "ies"} ›
          </span>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
    </tr>
  );
}

/** "Why is it moving?": the headlines about one market, plus its live change and a Trade link. */
function WhyMoving({
  symbol,
  headlines,
  now,
  onClose,
}: {
  symbol: string;
  headlines: Headline[];
  now: number;
  onClose: () => void;
}) {
  const m = marketInfo(symbol);
  const tick = useLiveTick(symbol);
  const about = headlines.filter((h) => mentions(h, focusWords(symbol)));
  const pct = tick?.changePercent24h;
  return (
    <div className="border-border mb-8 rounded-2xl border p-5">
      <div className="flex flex-wrap items-center gap-3">
        <CoinBadge symbol={symbol} className="size-9" />
        <div className="min-w-0">
          <p className="text-[18px] font-bold">Why is {m?.name ?? symbol} moving?</p>
          <p className="text-muted text-[13.5px]">
            {pct === undefined ? (
              "Waiting for the live price…"
            ) : (
              <>
                {pct >= 0 ? "Up" : "Down"}{" "}
                <b className={pct >= 0 ? "text-profit" : "text-loss"}>
                  {Math.abs(pct).toFixed(2)}%
                </b>{" "}
                in the last 24 hours.{" "}
                {about.length ? "Here's what the news says:" : "No headlines about it right now."}
              </>
            )}
          </p>
        </div>
        <Link
          href={`/trade?symbol=${symbol}`}
          className="bg-brand text-brand-foreground ml-auto rounded-lg px-3.5 py-2 text-[13px] font-semibold hover:opacity-90"
        >
          Open chart
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
      {about.length > 0 && (
        <div className="mt-4">
          <HeadlinesTable
            items={about.slice(0, 6)}
            now={now}
            state={{ loaded: true, failed: false }}
          />
        </div>
      )}
      <p className="text-muted mt-3 text-[12px]">
        Prices also move with no news at all: big traders buying or selling, or a level many people
        watch. News is one clue, not the whole story.
      </p>
    </div>
  );
}
