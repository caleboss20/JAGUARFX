"use client";
/**
 * Reports (/reports): your trading, sliced every way a serious trader looks
 * at it, each section with one plain sentence on what it tells you.
 *
 *   Top         your edge and your leak (the best and worst slice with enough
 *               trades), then the key figures
 *   Curve       your result over time
 *   When        weekday x hour heatmap, and by weekday
 *   What        by market, buy vs sell
 *   How         hold time, how trades ended, results in R
 *   Journal     setup grade, plan, mistakes, feelings, plan followed
 *   Months      one row per month
 *
 * Filters (period, market, side) apply to everything. Works the same on paper
 * accounts and on imported history.
 */
import { ExcursionsSection } from "./excursions-section";
import { ArrowRight, ChevronDown, TrendingDown, TrendingUp, Upload } from "lucide-react";
import { RealAccountPicker, useScope } from "@/features/real/scope";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { useNow } from "@/features/plan/use-now";
import { usePlans } from "@/features/plan/plan-store";
import { useCaptures, useReviews } from "@/features/journal/journal-store";
import { R_BUCKETS, rDistribution } from "@/features/journal/journal-stats";
import { riskUsd, sessionAt } from "@/features/journal/trade-story";
import { useAccounts, usePaperAccount } from "@/features/trade/paper-engine";
import { JournalDownload } from "@/features/journal/components/journal-download";
import { BalanceChart } from "@/features/dashboard/components/balance-chart";
import {
  AFTER_LABELS,
  afterWhat,
  groupBy,
  heatmap,
  plannedRrBucket,
  RISK_LABELS,
  riskBuckets,
  RR_LABELS,
  tradeNumberOfDay,
  holdBucket,
  hourLabel,
  hourOf,
  HOLD_BUCKETS,
  insights,
  overview,
  weekdayOf,
  WEEKDAYS,
  type Group,
  type ReportTrade,
} from "./report-stats";

const DAY = 86_400_000;
const PERIODS = [
  { key: "7D", label: "7D" },
  { key: "30D", label: "30D" },
  { key: "90D", label: "90D" },
  { key: "YTD", label: "This year" },
  { key: "All", label: "All" },
] as const;
type PeriodKey = (typeof PERIODS)[number]["key"];

const EXITS: Record<string, string> = {
  "take-profit": "Hit take profit",
  "stop-loss": "Hit stop loss",
  manual: "Closed by you",
  "stop-out": "Stopped out (margin)",
  "rule-break": "Closed: challenge rule broken",
};

const marketName = (s: string) => marketInfo(s)?.displayName ?? s;
const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const ratio = (n: number) => (n === Infinity ? "No losses" : n.toFixed(2));
const duration = (ms: number) => {
  if (ms <= 0) return "0 min";
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m} min`;
  const h = ms / 3_600_000;
  if (h < 24) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} days`;
};

export function ReportsPage() {
  const account = usePaperAccount();
  const accounts = useAccounts();
  const info = accounts.list.find((x) => x.id === accounts.active);
  const reviews = useReviews();
  const captures = useCaptures();
  const { plans } = usePlans();
  const now = useNow();
  const [period, setPeriod] = useState<PeriodKey>("All");
  const [market, setMarket] = useState("all");
  const [side, setSide] = useState<"all" | "buy" | "sell">("all");

  const all = account.closed as ReportTrade[];
  const markets = useMemo(() => [...new Set(all.map((t) => t.symbol))].sort(), [all]);

  const trades = useMemo(() => {
    const from =
      period === "All" || !now
        ? 0
        : period === "YTD"
          ? new Date(new Date(now).getFullYear(), 0, 1).getTime()
          : now - Number(period.replace("D", "")) * DAY;
    return all.filter(
      (t) =>
        t.closedAt >= from &&
        (market === "all" || t.symbol === market) &&
        (side === "all" || t.side === side),
    );
  }, [all, period, market, side, now]);

  const data = useMemo(() => {
    const ov = overview(trades, account.startingBalance);
    const planName = (t: ReportTrade) => {
      const r = reviews[t.id];
      if (r?.planId === "none") return "No plan";
      if (r?.planId) return plans.find((p) => p.id === r.planId)?.name ?? "A deleted plan";
      return captures[t.id]?.plan?.name ?? null;
    };
    const nth = tradeNumberOfDay(trades);
    const after = afterWhat(trades);
    const risked = riskBuckets(trades, account.startingBalance, riskUsd);
    const slices = {
      session: groupBy(trades, (t) => sessionAt(t.openedAt), undefined, [
        "Asia",
        "London",
        "London + New York",
        "New York",
        "After New York",
      ]),
      nth: groupBy(
        trades,
        (t) => nth.get(t.id),
        (k) =>
          k === "4+" ? "4th or later" : `${k}${k === "1" ? "st" : k === "2" ? "nd" : "rd"} trade`,
        ["1", "2", "3", "4+"],
      ),
      after: groupBy(
        trades,
        (t) => after.get(t.id),
        (k) => AFTER_LABELS[k],
        ["first", "win", "loss", "fast-loss"],
      ),
      risk: groupBy(
        trades,
        (t) => risked.get(t.id),
        (k) => RISK_LABELS[k],
        ["a", "b", "c", "d", "e"],
      ),
      rr: groupBy(trades, plannedRrBucket, (k) => RR_LABELS[k], ["a", "b", "c", "d"]),
      execution: groupBy(
        trades,
        (t) => reviews[t.id]?.execution,
        (k) => `${k} execution`,
        ["Great", "Good", "Okay", "Poor"],
      ),
      reason: groupBy(trades, (t) => reviews[t.id]?.reasons),
      year: groupBy(trades, (t) => String(new Date(t.closedAt).getFullYear())).sort((a, b) =>
        b.key.localeCompare(a.key),
      ),
      weekday: groupBy(
        trades,
        (t) => String(weekdayOf(t.openedAt)),
        (k) => WEEKDAYS[Number(k)],
        ["0", "1", "2", "3", "4", "5", "6"],
      ),
      hour: groupBy(
        trades,
        (t) => String(hourOf(t.openedAt)),
        (k) => hourLabel(Number(k)),
        Array.from({ length: 24 }, (_, i) => String(i)),
      ),
      market: groupBy(trades, (t) => t.symbol, marketName),
      side: groupBy(
        trades,
        (t) => t.side,
        (k) => (k === "buy" ? "Buy (long)" : "Sell (short)"),
        ["buy", "sell"],
      ),
      hold: groupBy(
        trades,
        holdBucket,
        (k) => HOLD_BUCKETS.find((b) => b.key === k)!.label,
        HOLD_BUCKETS.map((b) => b.key),
      ),
      exit: groupBy(
        trades,
        (t) => t.reason,
        (k) => EXITS[k] ?? k,
      ),
      setup: groupBy(
        trades,
        (t) => reviews[t.id]?.setup,
        (k) => `Setup ${k}`,
        ["A+", "A", "B", "C"],
      ),
      plan: groupBy(trades, planName),
      mistake: groupBy(trades, (t) => reviews[t.id]?.mistakes.filter((m) => m !== "None")),
      feeling: groupBy(trades, (t) => reviews[t.id]?.feelingIn),
      followed: groupBy(
        trades,
        (t) =>
          reviews[t.id]?.followedPlan === undefined
            ? null
            : reviews[t.id]!.followedPlan
              ? "yes"
              : "no",
        (k) => (k === "yes" ? "Followed my plan" : "Broke my plan"),
        ["yes", "no"],
      ),
      month: groupBy(
        trades,
        (t) => {
          const d = new Date(t.closedAt);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        },
        (k) =>
          new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, 1).toLocaleString(undefined, {
            month: "long",
            year: "numeric",
          }),
      ).sort((a, b) => b.key.localeCompare(a.key)),
    };
    const tips = insights(
      [
        { name: "on", groups: slices.weekday },
        { name: "at", groups: slices.hour },
        { name: "on", groups: slices.market },
        {
          name: "when you",
          groups: slices.side.map((g) => ({ ...g, label: g.key === "buy" ? "buy" : "sell" })),
        },
        {
          name: "holding",
          groups: slices.hold.map((g) => ({ ...g, label: g.label.toLowerCase() })),
        },
        { name: "with", groups: slices.setup.map((g) => ({ ...g, label: `setup ${g.key}` })) },
        { name: "feeling", groups: slices.feeling },
        {
          name: "in the",
          groups: slices.session.map((g) => ({ ...g, label: `${g.label} session` })),
        },
        {
          name: "on your",
          groups: slices.nth
            .filter((g) => g.key !== "1")
            .map((g) => ({ ...g, label: `${g.label} of the day` })),
        },
        {
          name: "trading",
          groups: slices.after
            .filter((g) => g.key !== "first")
            .map((g) => ({ ...g, label: g.label.toLowerCase() })),
        },
        {
          name: "risking",
          groups: slices.risk.map((g) => ({ ...g, label: g.label.toLowerCase() })),
        },
        {
          name: "after the mistake",
          groups: slices.mistake.map((g) => ({ ...g, label: `"${g.label}"` })),
        },
      ],
      trades.length,
    );
    const sorted = [...trades].sort((a, b) => a.closedAt - b.closedAt);
    const curve = [{ time: (sorted[0]?.openedAt ?? now) - 1, balance: 0 }];
    for (const t of sorted)
      curve.push({ time: t.closedAt, balance: curve[curve.length - 1].balance + t.pnl });
    return { ov, slices, tips, curve, heat: heatmap(trades), rDist: rDistribution(trades) };
  }, [trades, account.startingBalance, reviews, captures, plans, now]);

  const journaled =
    data.slices.setup.length +
      data.slices.mistake.length +
      data.slices.feeling.length +
      data.slices.followed.length >
    0;
  const { ov } = data;

  if (!now) return <div className="min-h-96" />;

  if (!all.length)
    return (
      <div className="mx-auto max-w-3xl">
        <Header name={info?.name} />
        <div className="border-border bg-surface mt-6 rounded-xl border p-6 text-center">
          <p className="text-[15px] font-semibold">No closed trades yet</p>
          <p className="text-muted mt-1 text-[13px]">
            Your reports fill in as you close practice trades.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              href="/trade"
              className="bg-brand flex h-9 items-center rounded-md px-4 text-[13px] font-semibold text-white"
            >
              Trade
            </Link>
          </div>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl">
      <Header name={info?.name} />

      {/* ---- Filters ---- */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div
          className="bg-foreground/[0.05] flex rounded-lg p-0.5"
          role="tablist"
          aria-label="Period"
        >
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              onClick={() => setPeriod(p.key)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[12.5px] font-medium",
                period === p.key
                  ? "bg-surface text-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <select
          value={market}
          onChange={(e) => setMarket(e.target.value)}
          aria-label="Market"
          className="border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]"
        >
          <option value="all">All markets</option>
          {markets.map((m) => (
            <option key={m} value={m}>
              {marketName(m)}
            </option>
          ))}
        </select>
        <select
          value={side}
          onChange={(e) => setSide(e.target.value as typeof side)}
          aria-label="Side"
          className="border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]"
        >
          <option value="all">Buys and sells</option>
          <option value="buy">Buys only</option>
          <option value="sell">Sells only</option>
        </select>
        <span className="text-muted ml-auto text-[12.5px]">
          {ov.trades.toLocaleString("en-US")} trade{ov.trades === 1 ? "" : "s"}
        </span>
      </div>

      {!trades.length ? (
        <p className="text-muted mt-8 text-center text-[13px]">No trades match these filters.</p>
      ) : (
        <>
          {/* ---- Edge and leak ---- */}
          {data.tips.length > 0 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {data.tips.map((t) => (
                <div
                  key={t.title}
                  className="border-border bg-surface flex gap-3 rounded-xl border p-4"
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-full",
                      t.tone === "good" ? "bg-profit/10" : "bg-loss/10",
                    )}
                  >
                    {t.tone === "good" ? (
                      <TrendingUp className="text-profit size-4" aria-hidden />
                    ) : (
                      <TrendingDown className="text-loss size-4" aria-hidden />
                    )}
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold">{t.title}</p>
                    <p className="text-muted mt-0.5 text-[12.5px]">{t.text}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ---- Key figures ---- */}
          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Kpi
              label="Net result"
              value={signed(ov.net)}
              tone={ov.net}
              sub={`${ov.wins} won, ${ov.losses} lost`}
            />
            <Kpi
              label="Win rate"
              value={`${ov.winRate.toFixed(1)}%`}
              sub="Trades that made money"
            />
            <Kpi
              label="Profit factor"
              value={ratio(ov.profitFactor)}
              sub="Money won for each $1 lost. Above 1.5 is strong"
            />
            <Kpi
              label="Expectancy"
              value={signed(ov.expectancy)}
              tone={ov.expectancy}
              sub={
                ov.withR
                  ? `${ov.expectancyR >= 0 ? "+" : ""}${ov.expectancyR.toFixed(2)}R: what one trade is worth on average`
                  : "What one trade is worth on average"
              }
            />
            <Kpi
              label="Average win / loss"
              value={`${formatMoney(ov.avgWin)} / ${formatMoney(Math.abs(ov.avgLoss))}`}
              sub={`A win pays ${ratio(ov.payoff)} times a loss`}
            />
            <Kpi
              label="Biggest drawdown"
              value={formatMoney(-ov.maxDrawdown)}
              tone={-ov.maxDrawdown}
              sub={`${ov.maxDrawdownPct.toFixed(1)}% from a high: the worst stretch`}
            />
            <Kpi
              label="Longest streaks"
              value={`${ov.maxWinStreak} won / ${ov.maxLossStreak} lost`}
              sub="In a row. Plan for the losing one"
            />
            <Kpi
              label="Costs paid"
              value={formatMoney(ov.costs)}
              sub="Commission and swap, already in the result"
            />
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Kpi small label="Green days" value={`${ov.greenDays} of ${ov.tradingDays}`} />
            <Kpi
              small
              label="Best day"
              value={ov.bestDay ? signed(ov.bestDay.net) : "None"}
              tone={ov.bestDay?.net}
              sub={ov.bestDay ? fmtDay(ov.bestDay.day) : undefined}
            />
            <Kpi
              small
              label="Worst day"
              value={ov.worstDay ? signed(ov.worstDay.net) : "None"}
              tone={ov.worstDay?.net}
              sub={ov.worstDay ? fmtDay(ov.worstDay.day) : undefined}
            />
            <Kpi
              small
              label="Hold time: wins / losses"
              value={`${duration(ov.avgHoldWin)} / ${duration(ov.avgHoldLoss)}`}
            />
          </div>

          {/* ---- Curve ---- */}
          <Section
            title="Your result over time"
            note="The total of your closed trades, trade after trade."
          >
            <div className="border-border bg-surface rounded-xl border p-4">
              <BalanceChart points={data.curve} />
            </div>
          </Section>

          {/* ---- When ---- */}
          <Section
            title="When you trade"
            note="By the time your trades opened, in your own time zone. Green made money, red lost it."
          >
            <Heatmap heat={data.heat} />
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <GroupTable title="By weekday" rows={data.slices.weekday} />
              <GroupTable title="By hour" rows={data.slices.hour} />
              <GroupTable title="By session (London, New York...)" rows={data.slices.session} />
            </div>
          </Section>

          {/* ---- What ---- */}
          <Section title="What you trade" note="Which markets and which direction pay you.">
            <div className="grid gap-3 lg:grid-cols-2">
              <GroupTable title="By market" rows={data.slices.market} />
              <GroupTable title="Buy or sell" rows={data.slices.side} />
            </div>
          </Section>

          {/* ---- How ---- */}
          <Section
            title="How you trade"
            note="How long you hold, how trades end, and how big wins and losses are against your risk."
          >
            <div className="grid gap-3 lg:grid-cols-2">
              <GroupTable title="By hold time" rows={data.slices.hold} />
              <GroupTable title="How trades ended" rows={data.slices.exit} />
            </div>
            <RChart counts={data.rDist} withR={ov.withR} total={ov.trades} />
          </Section>

          <ExcursionsSection trades={trades} />

          {/* ---- Habits ---- */}
          <Section
            title="Your habits"
            note="The patterns behind most blown accounts: too many trades, revenge trades, and risk that jumps around."
          >
            <div className="grid gap-3 lg:grid-cols-2">
              <GroupTable title="Trade number of the day" rows={data.slices.nth} />
              <GroupTable title="What came just before" rows={data.slices.after} />
              <GroupTable
                title="Risk taken (% of the account)"
                rows={data.slices.risk}
                empty="Trades without a stop loss have no risk to measure."
              />
              <GroupTable
                title="Planned reward : risk"
                rows={data.slices.rr}
                empty="Set a take profit to see this."
              />
            </div>
          </Section>

          {/* ---- Journal ---- */}
          <Section
            title="Your journal, scored"
            note="What your reviews say about your results. The more trades you review, the sharper this gets."
          >
            {journaled || data.slices.plan.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                <GroupTable
                  title="By setup grade"
                  rows={data.slices.setup}
                  empty="Grade your setups in the Journal."
                />
                <GroupTable
                  title="By plan"
                  rows={data.slices.plan}
                  empty="Pick a plan on your trades."
                />
                <GroupTable
                  title="By mistake"
                  rows={data.slices.mistake}
                  empty="No mistakes noted. Nice, or not reviewed yet."
                />
                <GroupTable
                  title="By feeling going in"
                  rows={data.slices.feeling}
                  empty="Say how you felt in your reviews."
                />
                <GroupTable
                  title="Plan followed?"
                  rows={data.slices.followed}
                  empty='Answer "Did you follow your plan?" in your reviews.'
                />
                <GroupTable
                  title="By execution"
                  rows={data.slices.execution}
                  empty="Grade how well you executed in your reviews."
                />
                <GroupTable
                  title="By reason for the trade"
                  rows={data.slices.reason}
                  empty="Pick your reasons in your reviews."
                />
              </div>
            ) : (
              <div className="border-border bg-surface flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
                <p className="text-muted text-[13px]">
                  Review your trades in the Journal (setup grade, mistakes, feelings) and this
                  section shows which ones cost you money.
                </p>
                <Link
                  href="/journal"
                  className="border-border hover:bg-foreground/5 flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium"
                >
                  Open the Journal <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            )}
          </Section>

          {/* ---- Months ---- */}
          <Section title="Month by month" note="Newest first.">
            {data.slices.year.length > 1 && (
              <div className="mb-3">
                <GroupTable title="Year by year" rows={data.slices.year} />
              </div>
            )}
            <GroupTable rows={data.slices.month} />
          </Section>
        </>
      )}
    </div>
  );
}

const fmtDay = (key: string) =>
  new Date(
    Number(key.slice(0, 4)),
    Number(key.slice(5, 7)) - 1,
    Number(key.slice(8)),
  ).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function Header({ name }: { name?: string }) {
  const real = useScope().kind === "real";
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1 className="text-[22px] font-semibold tracking-tight">
        {real ? "Broker reports" : "Reports"}
      </h1>
      <p className="text-muted text-[13px]">
        Where your money comes from, and where it goes{name ? ` · ${name}` : ""}.
      </p>
      <div className="ml-auto flex items-center gap-2 self-center">
        <JournalDownload />
      </div>
      {real && (
        <div className="flex items-center gap-2 self-center">
          <RealAccountPicker />
          <Link
            href="/real/import"
            className="border-border hover:bg-foreground/5 flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium"
          >
            <Upload className="size-3.5" aria-hidden /> Update with a newer file
          </Link>
        </div>
      )}
      <details
        className="group border-border bg-surface mt-3 w-full rounded-xl border px-4 py-3"
        open
      >
        <summary className="flex cursor-pointer list-none items-center justify-between text-[13.5px] font-semibold">
          What are reports for?
          <ChevronDown
            className="text-muted size-4 transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="text-muted mt-2 max-w-3xl space-y-1.5 text-[13px] leading-relaxed">
          <p>
            Your Journal shows your trades one by one. Reports add them all up, so you see the
            patterns you can&apos;t see one trade at a time:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <span className="text-foreground font-medium">When you make money.</span> Maybe your
              mornings pay and your evenings lose.
            </li>
            <li>
              <span className="text-foreground font-medium">What you&apos;re good at.</span> One
              market or one setup may be making all of your profit.
            </li>
            <li>
              <span className="text-foreground font-medium">What your habits cost.</span> How much
              moving your stop, or trading bored, really costs you.
            </li>
          </ul>
          <p>
            Find one leak and stop it, and your results improve without a single new strategy.
            That&apos;s what professional traders use reports for.
          </p>
        </div>
      </details>
    </div>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
      <p className="text-muted mt-0.5 mb-3 text-[12.5px]">{note}</p>
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  sub,
  tone,
  small,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: number;
  small?: boolean;
}) {
  return (
    <div className="border-border bg-surface rounded-xl border p-3">
      <p className="text-muted text-[11.5px]">{label}</p>
      <p
        className={cn(
          "mt-0.5 font-semibold tabular-nums",
          small ? "text-[15px]" : "text-[19px]",
          tone !== undefined && tone > 0 && "text-profit",
          tone !== undefined && tone < 0 && "text-loss",
        )}
      >
        {value}
      </p>
      {sub && <p className="text-muted mt-0.5 text-[11.5px] leading-snug">{sub}</p>}
    </div>
  );
}

/** A slice as a table, each row with a bar for its result (green made money, red lost it). */
export function GroupTable({
  title,
  rows,
  empty,
}: {
  title?: string;
  rows: Group[];
  empty?: string;
}) {
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.net)));
  return (
    <div className="border-border bg-surface overflow-hidden rounded-xl border">
      {title && (
        <p className="border-border border-b px-4 py-2.5 text-[13px] font-semibold">{title}</p>
      )}
      {rows.length === 0 ? (
        <p className="text-muted px-4 py-3 text-[12.5px]">{empty ?? "Nothing here yet."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] tabular-nums">
            <thead className="text-muted">
              <tr className="text-left">
                <th className="px-4 py-1.5 font-medium" />
                <th className="px-2 py-1.5 text-right font-medium">Trades</th>
                <th className="px-2 py-1.5 text-right font-medium">Won</th>
                <th className="px-2 py-1.5 text-right font-medium">Avg R</th>
                <th className="px-2 py-1.5 text-right font-medium">Factor</th>
                <th className="w-[38%] px-4 py-1.5 text-right font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-4 py-1.5 whitespace-nowrap">{r.label}</td>
                  <td className="px-2 py-1.5 text-right">{r.trades}</td>
                  <td className="px-2 py-1.5 text-right">{Math.round(r.winRate)}%</td>
                  <td className="px-2 py-1.5 text-right">
                    {r.avgR ? `${r.avgR > 0 ? "+" : ""}${r.avgR.toFixed(2)}` : "-"}
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    {r.profitFactor === Infinity ? "∞" : r.profitFactor.toFixed(2)}
                  </td>
                  <td className="px-4 py-1.5">
                    <div className="flex items-center justify-end gap-2">
                      <div className="bg-foreground/[0.05] relative h-1.5 w-24 shrink-0 overflow-hidden rounded-full max-sm:hidden">
                        <div
                          className={cn(
                            "absolute inset-y-0 left-0 rounded-full",
                            r.net >= 0 ? "bg-profit" : "bg-loss",
                          )}
                          style={{ width: `${max ? (Math.abs(r.net) / max) * 100 : 0}%` }}
                        />
                      </div>
                      <span
                        className={cn(
                          "w-24 text-right font-medium",
                          r.net >= 0 ? "text-profit" : "text-loss",
                        )}
                      >
                        {signed(r.net)}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Weekday x hour: each cell's colour is its result (deeper = bigger). */
function Heatmap({ heat }: { heat: ReturnType<typeof heatmap> }) {
  const used = heat.cells.flat().some((c) => c.trades);
  // Only the hours you actually trade (plus a little either side), so the grid stays readable.
  const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) =>
    heat.cells.some((row) => row[h].trades),
  );
  const lo = used ? Math.max(0, Math.min(...hours) - 1) : 0;
  const hi = used ? Math.min(23, Math.max(...hours) + 1) : 23;
  const cols = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <div className="border-border bg-surface overflow-x-auto rounded-xl border p-4">
      <table className="text-[11px] tabular-nums">
        <thead>
          <tr>
            <th />
            {cols.map((h) => (
              <th key={h} className="text-muted px-0.5 pb-1 text-center font-normal">
                {String(h).padStart(2, "0")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heat.cells.map((row, d) => (
            <tr key={d}>
              <td className="text-muted pr-2 text-right">{WEEKDAYS[d]}</td>
              {cols.map((h) => {
                const c = row[h];
                const k = heat.maxAbs ? Math.abs(c.net) / heat.maxAbs : 0;
                return (
                  <td key={h} className="p-0.5">
                    <div
                      title={
                        c.trades
                          ? `${WEEKDAYS[d]} ${hourLabel(h)}: ${c.trades} trade${c.trades > 1 ? "s" : ""}, ${signed(c.net)}`
                          : undefined
                      }
                      className={cn(
                        "size-7 rounded",
                        !c.trades && "bg-foreground/[0.04]",
                        c.trades > 0 && (c.net >= 0 ? "bg-profit" : "bg-loss"),
                      )}
                      style={c.trades ? { opacity: 0.25 + 0.75 * k } : undefined}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How many trades ended in each R band. */
export function RChart({
  counts,
  withR,
  total,
}: {
  counts: number[];
  withR: number;
  total: number;
}) {
  const max = Math.max(1, ...counts);
  return (
    <div className="border-border bg-surface mt-3 rounded-xl border p-4">
      <p className="text-[13px] font-semibold">Results in R</p>
      <p className="text-muted mt-0.5 text-[12px]">
        1R is what you risked from entry to stop loss. Good traders keep losses near −1R and let
        wins run past 2R.
        {withR < total &&
          ` ${total - withR} trade${total - withR > 1 ? "s" : ""} had no stop loss, so their R is unknown.`}
      </p>
      <div className="mt-3 flex gap-2">
        {counts.map((n, i) => (
          <div key={R_BUCKETS[i].label} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-muted text-[11px] tabular-nums">{n}</span>
            <div className="flex h-24 w-full items-end">
              <div
                className={cn("w-full rounded-t", i < 3 ? "bg-loss" : "bg-profit")}
                style={{ height: `${(n / max) * 100}%`, minHeight: n ? 4 : 0, opacity: 0.85 }}
              />
            </div>
            <span className="text-muted text-[10.5px] whitespace-nowrap">{R_BUCKETS[i].label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
