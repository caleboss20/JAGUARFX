"use client";
/**
 * News (/news), laid out like TradingView's watchlist pages (big headings,
 * clean tables, grouped rows) with Jaguar's own extras for beginners:
 *
 *   Overview   coming up (big reports) · latest headlines · your markets · news mix
 *   Headlines  Time | Markets | Headline | Provider   (All / Crypto / Forex / Stocks /
 *              My markets, plus search)
 *   Calendar   grouped by day; tap a report for what it is and why it moves prices
 *   Markets    indices, stocks, commodities, forex and crypto; tap one and a panel
 *              slides in: "Why is it moving?" with the stories about it
 */
import {
  NEWS_AFTER_MS,
  NEWS_BEFORE_MS,
  NEWS_SPREAD_CROSS,
  NEWS_SPREAD_CRYPTO,
  NEWS_SPREAD_MAJOR,
  ROLLOVER_SPREAD,
} from "@/features/trade/news-spread";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Lightbulb,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { CurrencyFlag } from "@/features/market/components/flag";
import { marketInfo } from "@/features/market/symbols";
import { useNow } from "@/features/plan/use-now";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  affects,
  countdown,
  currenciesFor,
  CURRENCY_NAMES,
  dayMood,
  eventGuide,
  expectation,
  nextBigEvent,
  type CalendarEvent,
  type Impact,
} from "../calendar";
import {
  headlineTags,
  marketWords,
  mentions,
  pictureSrc,
  timeAgo,
  type Headline,
} from "../headlines";
import { dayChange, GROUP_LABELS, type Quote } from "../quotes";
import { reloadHeadlines, useCalendar, useHeadlines, useQuotes } from "../use-news";
import { MarketIcon } from "./market-icon";
import { openStory, StoryReader, storyLink, useOpenStory } from "./story-reader";
import { ALL_ROWS, MarketDrawer, MarketsBoard, rowFor, type BoardRow } from "./markets-board";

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
  const quoteFeed = useQuotes();
  const quotes = useMemo(() => new Map(quoteFeed.data.map((q) => [q.id, q])), [quoteFeed.data]);
  const [tab, setTab] = useLocalPref<string>("jaguar-news-tab2", "overview");
  const [group, setGroup] = useLocalPref<string>("jaguar-news-group", "all");
  // "Why is it moving?": the market whose side panel is open.
  const [focus, setFocus] = useState<string | null>(null);
  const focusRow = focus ? rowFor(focus) : undefined;
  const pick = (id: string) => rowFor(id) && setFocus(id);
  // The story open in the preview panel (any headline click opens it).
  const reading = useOpenStory();
  const myRows = myMarkets.map(rowFor).filter((r): r is BoardRow => !!r);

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
            title="Top stories"
            action={{ label: "All headlines", onClick: () => setTab("headlines") }}
          >
            <TopStories feed={feed} now={now} onPick={pick} />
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
            <MarketsBoard
              rows={myRows}
              quotes={quotes}
              headlines={feed.data}
              grouped={false}
              selected={focus}
              onPick={pick}
            />
          </Section>
          <Section
            title="Biggest moves today"
            action={{ label: "All markets", onClick: () => setTab("markets") }}
          >
            <Movers quotes={quotes} loaded={quoteFeed.loaded} onPick={pick} />
          </Section>
          <Section title="What the news is about">
            <NewsMix headlines={feed.data} events={calendar.data} now={now} />
          </Section>
        </>
      )}

      {tab === "headlines" && (
        <Section title="Latest headlines">
          <HeadlinesTab feed={feed} now={now} myMarkets={myMarkets} onPick={pick} />
        </Section>
      )}

      {tab === "calendar" && (
        <Section title="Economic calendar">
          {/* What big news does to your costs, like at a real broker (news-spread.ts). */}
          <p className="text-muted mb-3 max-w-2xl text-[12.5px] leading-relaxed">
            <b className="text-foreground">Around a high-impact report, spreads widen.</b> From{" "}
            {NEWS_BEFORE_MS / 60_000} minutes before to {NEWS_AFTER_MS / 60_000} minutes after,
            Jaguar charges what a real broker does: about {NEWS_SPREAD_MAJOR}× the normal spread on
            major pairs, {NEWS_SPREAD_CROSS}× on cross pairs and gold, {NEWS_SPREAD_CRYPTO}× on
            crypto, and about {ROLLOVER_SPREAD}× on forex at the 5pm New York rollover. A tight stop
            can be hit by the spread alone. Jaguar reminds you 15 minutes before big news for the
            markets you trade. Most professionals don&apos;t open new trades until it&apos;s out and
            prices calm down.
          </p>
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
          <div className="mb-2">
            <Pills
              options={[
                { id: "all", label: "All" },
                ...(Object.keys(GROUP_LABELS) as (keyof typeof GROUP_LABELS)[]).map((g) => ({
                  id: g,
                  label: GROUP_LABELS[g],
                })),
              ]}
              value={group}
              onChange={setGroup}
            />
          </div>
          <MarketsBoard
            rows={group === "all" ? ALL_ROWS : ALL_ROWS.filter((r) => r.group === group)}
            quotes={quotes}
            headlines={feed.data}
            selected={focus}
            onPick={pick}
          />
          <p className="text-muted mt-3 text-[12px]">
            Click any market to see why it&apos;s moving. Crypto is live; stocks, indices,
            commodities and forex are about a minute behind. Change is since yesterday&apos;s close
            (24 hours for crypto).
            {quoteFeed.failed && " Some prices couldn't load right now; they'll retry in a minute."}
          </p>
        </Section>
      )}

      {focusRow && (
        <MarketDrawer
          row={focusRow}
          quotes={quotes}
          headlines={feed.data}
          now={now}
          onClose={() => setFocus(null)}
        />
      )}

      {reading && (
        <StoryReader
          story={reading}
          now={now}
          onClose={() => openStory(null)}
          onPick={(id) => {
            openStory(null);
            pick(id);
          }}
        />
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
            className="text-muted hover:text-foreground flex items-center gap-0.5 text-[13px] font-medium"
          >
            {action.label} <ChevronRight className="size-4" />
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

/** Round icons for the markets a headline is about; click one for "why is it moving?". */
function TagIcons({ tags, onPick }: { tags: string[]; onPick?: (id: string) => void }) {
  return (
    <span className="flex -space-x-1.5">
      {tags.map((t) => {
        const row = rowFor(t);
        const icon = <MarketIcon id={row?.id ?? t} className="ring-surface size-6 ring-2" />;
        return row && onPick ? (
          <button
            key={t}
            type="button"
            title={`${row.name}: why is it moving?`}
            onClick={() => onPick(row.id)}
            className="rounded-full transition-transform hover:z-10 hover:scale-110"
          >
            {icon}
          </button>
        ) : (
          <span key={t} title={CURRENCY_NAMES[t] ?? row?.name ?? t} className="rounded-full">
            {icon}
          </span>
        );
      })}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Overview pieces
// ---------------------------------------------------------------------------

/**
 * Like a news site's front page: one lead story with a big picture, a short
 * list beside it, then a grid of picture cards.
 */
function TopStories({
  feed,
  now,
  onPick,
}: {
  feed: { data: Headline[]; loaded: boolean; failed: boolean };
  now: number;
  onPick: (id: string) => void;
}) {
  if (!feed.loaded || feed.failed || !feed.data.length)
    return <HeadlinesTable items={[]} now={now} state={feed} />;
  const recent = feed.data.slice(0, 40);
  const withPics = recent.filter((h) => h.image);
  const lead = withPics[0] ?? recent[0];
  const side = recent.filter((h) => h !== lead).slice(0, 3);
  const cards = withPics.filter((h) => h !== lead && !side.includes(h)).slice(0, 6);
  const meta = (h: Headline) => (
    <span className="text-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
      <span>{timeAgo(h.at, now)}</span>
      <span className="text-foreground/75 font-medium">{h.source}</span>
      <TagIcons tags={headlineTags(h)} onPick={onPick} />
    </span>
  );
  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="flex flex-col">
          <a {...storyLink(lead)} className="group">
            <h3 className="text-[28px] leading-[1.18] font-bold tracking-tight group-hover:underline">
              {lead.title}
            </h3>
            {lead.summary && (
              <p className="text-foreground/75 mt-3 line-clamp-4 font-serif text-[17px] leading-relaxed">
                {lead.summary}
              </p>
            )}
          </a>
          {meta(lead)}
          <ul className="border-border/70 mt-6 border-t">
            {side.map((h) => (
              <li key={h.id} className="border-border/60 border-b py-3.5">
                <a
                  {...storyLink(h)}
                  className="line-clamp-2 text-[16px] leading-snug font-semibold hover:underline"
                >
                  {h.title}
                </a>
                <span className="text-muted mt-1 block text-[12.5px]">
                  {timeAgo(h.at, now)} · {h.source}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <a
          {...storyLink(lead)}
          aria-hidden
          tabIndex={-1}
          className="bg-foreground/[0.05] order-first block aspect-[16/9] overflow-hidden rounded-xl lg:order-none"
        >
          {lead.image && (
            // eslint-disable-next-line @next/next/no-img-element -- pictures from the news sites
            <img
              src={pictureSrc(lead.image)}
              alt=""
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          )}
        </a>
      </div>

      {cards.length > 0 && (
        <>
          <h3 className="border-foreground mt-10 mb-5 border-l-4 pl-3 text-[15px] font-bold tracking-wide uppercase">
            More top stories
          </h3>
          <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((h) => (
              <article key={h.id} className="group">
                <a {...storyLink(h)} className="block">
                  <span className="bg-foreground/[0.05] block aspect-[16/9] overflow-hidden rounded-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element -- pictures from the news sites */}
                    <img
                      src={pictureSrc(h.image ?? "")}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className="mt-3 line-clamp-3 text-[17px] leading-snug font-semibold group-hover:underline">
                    {h.title}
                  </span>
                </a>
                {meta(h)}
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}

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
          Next big report:
          <CurrencyFlag currency={next.currency} className="size-[18px]" />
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
        slices={top(curCounts, 6)}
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
  { id: "stocks", label: "Stocks" },
  { id: "mine", label: "My markets" },
];

function HeadlinesTab({
  feed,
  now,
  myMarkets,
  onPick,
}: {
  feed: { data: Headline[]; loaded: boolean; failed: boolean };
  now: number;
  myMarkets: string[];
  onPick: (id: string) => void;
}) {
  const [topic, setTopic] = useLocalPref<string>("jaguar-news-topic", "all");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const words = [...new Set(myMarkets.flatMap(marketWords))];
  const q = query.trim().toLowerCase();
  const shown = feed.data.filter(
    (h) =>
      (topic === "mine" ? mentions(h, words) : topic === "all" || h.topic === topic) &&
      (!q || `${h.title} ${h.summary} ${h.source}`.toLowerCase().includes(q)),
  );
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Pills options={TOPICS} value={topic} onChange={setTopic} />
        <label className="border-border focus-within:border-foreground/40 flex h-9 w-full items-center gap-2 rounded-lg border px-3 sm:ml-auto sm:w-[240px]">
          <Search className="text-muted size-4 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search headlines"
            aria-label="Search headlines"
            className="placeholder:text-muted w-full bg-transparent text-[14px] outline-none"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
              <X className="text-muted hover:text-foreground size-3.5" />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={async () => {
            setRefreshing(true);
            await reloadHeadlines();
            setRefreshing(false);
          }}
          className="text-muted hover:text-foreground flex items-center gap-1.5 text-[13px]"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} /> Refresh
        </button>
      </div>
      <HeadlinesTable
        items={shown.slice(0, 60)}
        now={now}
        state={feed}
        onPick={onPick}
        empty={q ? `No headlines mention “${query.trim()}” right now.` : undefined}
      />
    </>
  );
}

/** Time | Markets | Headline | Provider, like TradingView's news table. */
function HeadlinesTable({
  items,
  now,
  state,
  onPick,
  empty = "No headlines here right now.",
}: {
  items: Headline[];
  now: number;
  state: { loaded: boolean; failed: boolean };
  onPick?: (id: string) => void;
  empty?: string;
}) {
  if (!state.loaded) return <Empty>Loading headlines…</Empty>;
  if (state.failed)
    return (
      <Empty>
        <CircleAlert className="mx-auto mb-1 size-5" />
        Couldn&apos;t load headlines right now. Try again in a minute.
      </Empty>
    );
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="border-border/70 border-t">
      {items.map((h) => (
        <li key={h.id} className="border-border/60 border-b">
          <article className="group flex gap-4 py-4 sm:gap-5">
            <a
              {...storyLink(h)}
              tabIndex={-1}
              aria-hidden
              className="bg-foreground/[0.05] relative block aspect-[16/10] w-[112px] shrink-0 overflow-hidden rounded-lg sm:w-[168px]"
            >
              {h.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- pictures from the news sites
                <img
                  src={pictureSrc(h.image)}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <span className="text-muted grid size-full place-items-center text-[12px] font-semibold">
                  {h.source}
                </span>
              )}
            </a>
            <div className="min-w-0 flex-1">
              <a
                {...storyLink(h)}
                className="line-clamp-2 text-[16.5px] leading-snug font-semibold tracking-[-0.005em] group-hover:underline"
              >
                {h.title}
              </a>
              {h.summary && (
                <p className="text-foreground/70 mt-1 line-clamp-2 hidden text-[14px] leading-relaxed sm:block">
                  {h.summary}
                </p>
              )}
              <div className="text-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
                <span>{timeAgo(h.at, now)}</span>
                <span className="text-foreground/75 font-medium">{h.source}</span>
                <TagIcons tags={headlineTags(h)} onPick={onPick} />
                <span className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openStory(h)}
                    className="text-foreground/80 hover:bg-foreground/[0.05] rounded-md px-2 py-1 font-medium"
                  >
                    Preview
                  </button>
                  <a
                    href={h.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:bg-foreground/[0.05] flex items-center gap-1 rounded-md px-2 py-1"
                  >
                    Original <ArrowUpRight className="size-3.5" />
                  </a>
                </span>
              </div>
            </div>
          </article>
        </li>
      ))}
    </ul>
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
          <th className={cn(th, "hidden w-[84px] text-right md:table-cell lg:w-[110px]")}>
            Expected
          </th>
          <th className={cn(th, "hidden w-[96px] pr-3 text-right md:table-cell lg:w-[110px]")}>
            Last time
          </th>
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
                <span className="flex items-center gap-2">
                  <CurrencyFlag currency={e.currency} />
                  {e.currency}
                </span>
              </td>
              <td className="py-3.5">
                <ImpactBars impact={e.impact} />
              </td>
              <td className="py-3.5 text-[15px]">
                <span className="flex items-center gap-2">
                  <span className="min-w-0">{e.title}</span>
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
// Movers
// ---------------------------------------------------------------------------

/** The five markets that moved most since yesterday (stocks, indices, commodities, forex). */
function Movers({
  quotes,
  loaded,
  onPick,
}: {
  quotes: Map<string, Quote>;
  loaded: boolean;
  onPick: (id: string) => void;
}) {
  if (!loaded) return <Empty>Loading prices…</Empty>;
  const movers = [...quotes.values()]
    .map((q) => ({ q, row: rowFor(q.id), pct: dayChange(q).pct }))
    .filter((x): x is { q: Quote; row: BoardRow; pct: number } => !!x.row && x.row.id !== "VIX")
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
    .slice(0, 5);
  if (!movers.length) return <Empty>Prices couldn&apos;t load right now.</Empty>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {movers.map(({ row, pct }) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onPick(row.id)}
          className="border-border hover:border-foreground/25 hover:bg-foreground/[0.02] rounded-xl border p-4 text-left transition-colors"
        >
          <span className="flex items-center gap-2">
            <MarketIcon id={row.id} className="size-7" />
            <span className="text-[14px] font-bold">{row.code}</span>
          </span>
          <span className="text-muted mt-2 block text-[12.5px] leading-snug">{row.name}</span>
          <span
            className={cn(
              "tabular mt-1 block text-[20px] font-bold",
              pct >= 0 ? "text-profit" : "text-loss",
            )}
          >
            {pct >= 0 ? "+" : "−"}
            {Math.abs(pct).toFixed(2)}%
          </span>
          <span className="text-muted flex items-center gap-0.5 text-[12px]">
            Why is it moving? <ChevronRight className="size-3.5" />
          </span>
        </button>
      ))}
    </div>
  );
}
