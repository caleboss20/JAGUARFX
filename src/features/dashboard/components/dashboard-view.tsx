"use client";

/**
 * The dashboard: the one screen that ties everything together.
 *
 *   [ period: Today 7D 30D 90D All ]
 *   [ Needs your attention ] [ open trades (live)                ]
 *   [ Jaguar Score + trend ] [ key numbers                       ]
 *   [                      ] [ balance curve                     ]
 *   [ Today (guardrails) ] [ rule breaks + streak ] [ recent     ]
 *   [ your patterns                         ] [ P&L calendar      ]
 *
 * Everything is read from the same stores the Trade screen, Strategy and
 * Journal write to, so it updates as you trade.
 */
import { ClassCard } from "@/features/classes/components/class-card";
import { GoalsCard } from "@/features/goals/goals-card";
import { ReviewRhythmCard } from "@/features/notes/components/review-rhythm-card";
import { FirstStepsCard } from "./first-steps-card";
import { executionGap, type ExecutionGap } from "@/features/mirror/adjustments";
import type { MirrorTrade } from "@/features/mirror/mirror";
import { TimeSpentCard } from "./time-spent-card";
import { SideCard } from "./side-card";
import { BestHoursCard } from "./best-hours-card";
import { ChallengeStrip } from "@/features/challenge/components/challenge-strip";
import { LevelBanner } from "./level-banner";
import { setFocus, useFocus } from "@/features/challenge/focus";
import { HuntCard } from "@/features/hunt/components/hunt-card";
import { ChallengesCard } from "@/features/challenge/components/challenges-card";
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, CircleCheck, Clock, Flame, ShieldCheck } from "lucide-react";
import { InfoTip } from "@/components/ui/info-tip";
import {
  EMPTY_REVIEW,
  reviewProgress,
  useCaptures,
  useReviews,
} from "@/features/journal/journal-store";
import { formatDuration, resultR } from "@/features/journal/trade-story";
import { breakEndsAt, inSessions, lossStreak } from "@/features/plan/plan-rules";
import { usePlans, type Plan } from "@/features/plan/plan-store";
import { useNow } from "@/features/plan/use-now";
import {
  todayStats,
  useDailyLimits,
  useAccounts,
  usePaperAccount,
  type ClosedTrade,
  type PaperState,
} from "@/features/trade/paper-engine";
import { marketInfo } from "@/features/market/symbols";
import { useHideMoney } from "@/features/trade/hide-money";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AccountHero } from "./account-hero";
import { ConsistencyCard } from "./consistency-card";
import { ComebackCard } from "@/features/comeback/components/comeback-card";
import { balanceCurve, keyFigures, periodStart, PERIODS, type Period } from "../dashboard-stats";
import { attention, patterns, ruleStreak, scoreTrend } from "../insights";
import { disciplineRun } from "../readiness";
import { checkTrades, computeScore, countBreaks, riskLookup } from "../jaguar-score";
import { AttentionCard } from "./attention-card";
import { BalanceChart } from "./balance-chart";
import { OpenPositions } from "./open-positions";
import { PatternsCard } from "./patterns-card";
import { PnlCalendar } from "./pnl-calendar";
import { ScoreCard } from "./score-card";
import { ReadyCard } from "./ready-card";
import { StreakCard } from "./streak-card";

const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const pnlClass = (n: number) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : "");

export function DashboardView() {
  const focus = useFocus();
  const account = usePaperAccount();
  const accounts = useAccounts();
  // Imported history: deposits and withdrawals move the balance, not the profit.
  const cashFlows = useMemo(
    () => accounts.list.find((x) => x.id === accounts.active)?.imported?.cashFlows ?? [],
    [accounts],
  );
  const netDeposits = cashFlows.reduce((s, f) => s + f.amount, 0);
  const captures = useCaptures();
  const reviews = useReviews();
  const { plans, activeId, ticks } = usePlans();
  const limits = useDailyLimits();
  const now = useNow();
  const [hideMoney] = useHideMoney();
  const [period, setPeriod] = useLocalPref<Period>("jaguar-dashboard-period", "30D");

  const activePlan = plans.find((p) => p.id === activeId);
  const from = now ? periodStart(period, now) : 0;
  const to = now || Infinity;

  // The score always looks at your last 100 trades (not the period picker).
  const score = useMemo(
    () =>
      computeScore({
        allTrades: account.closed,
        to,
        startingBalance: account.startingBalance,
        captures,
        reviews,
        riskFor: riskLookup(plans),
      }),
    [account, to, captures, reviews, plans],
  );
  const inPeriod = useMemo(
    () => account.closed.filter((t) => t.closedAt >= from && t.closedAt <= to),
    [account.closed, from, to],
  );
  const figures = keyFigures(inPeriod);
  const periodBreaks = useMemo(
    () =>
      countBreaks(
        checkTrades(inPeriod, {
          allTrades: account.closed,
          startingBalance: account.startingBalance,
          captures,
          riskFor: riskLookup(plans),
        }),
      ),
    [inPeriod, account, captures, plans],
  );
  const allChecks = useMemo(
    () =>
      checkTrades(account.closed, {
        allTrades: account.closed,
        startingBalance: account.startingBalance,
        captures,
        riskFor: riskLookup(plans),
      }),
    [account, captures, plans],
  );
  const streak = useMemo(() => ruleStreak(allChecks), [allChecks]);
  const discipline = useMemo(() => disciplineRun(allChecks), [allChecks]);
  // Rounded to the hour, so the trend isn't redone every minute.
  const trendNow = Math.floor(now / 3_600_000) * 3_600_000;
  const trend = useMemo(
    () =>
      trendNow
        ? scoreTrend(
            {
              allTrades: account.closed,
              startingBalance: account.startingBalance,
              captures,
              reviews,
              riskFor: riskLookup(plans),
            },
            trendNow,
          )
        : undefined,
    [account, captures, reviews, plans, trendNow],
  );
  const findings = useMemo(
    () => patterns(inPeriod, reviews, captures),
    [inPeriod, reviews, captures],
  );

  const today = todayStats(account);
  const risk = activePlan?.risk;
  const losses = lossStreak(account.closed);
  const ticked = activePlan ? (ticks[activePlan.id] ?? []).length : 0;
  // In a prop-firm challenge only the firm's rules apply, so no Jaguar plan nudges.
  const inChallenge = !!accounts.list.find((x) => x.id === accounts.active)?.challenge;
  const todo = attention({
    toReview: account.closed.filter((t) => {
      const { done, total } = reviewProgress(reviews[t.id] ?? EMPTY_REVIEW);
      return done < total;
    }).length,
    tradesToday: today.tradesToday,
    maxTrades: limits.maxTrades,
    lossUsed: today.lossUsed,
    lossLimit: limits.lossLimit,
    onBreakUntil: risk && now ? breakEndsAt(risk, losses, now) : undefined,
    hasPlan: !!activePlan || inChallenge,
    planHasHours: !!risk && risk.sessions.length > 0,
    openWithoutTarget: account.positions.filter((p) => p.takeProfit === undefined).length,
    boxesLeft: activePlan && !inChallenge ? Math.max(0, activePlan.criteria.length - ticked) : 0,
  });

  const curve = useMemo(
    () => balanceCurve(account.closed, account.startingBalance, from, now, cashFlows),
    [account.closed, account.startingBalance, from, now, cashFlows],
  );

  return (
    <div className={cn("space-y-4", hideMoney && "hide-money")}>
      {/* A challenge account shows the firm's goals; others show where you are: Cub, Wild or Apex */}
      {accounts.list.find((x) => x.id === accounts.active)?.challenge ? (
        <div className="border-border overflow-hidden rounded-lg border">
          <ChallengeStrip />
        </div>
      ) : focus === "challenges" ? (
        <div className="border-border bg-surface flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-[13.5px]">
          <span className="text-muted min-w-0 flex-1">
            Challenges come first for you. Cub, Wild and Apex are still here whenever you want them.
          </span>
          <Link href="/challenges" className="text-brand-ink font-semibold">
            Open Challenges
          </Link>
          <button type="button" onClick={() => setFocus("everything")} className="font-semibold">
            Show everything
          </button>
        </div>
      ) : (
        <LevelBanner
          info={accounts.list.find((x) => x.id === accounts.active)}
          now={now}
          balance={account.balance}
          start={account.startingBalance}
          tradeTimes={account.closed.map((t) => t.openedAt)}
        />
      )}

      {/* A new account's first three steps (goes away once they're done) */}
      <FirstStepsCard />

      {/* After a blown account or failed challenge: a calm way back (comeback.ts) */}
      <ComebackCard now={now} />

      {/* Your money, big and clear; the period buttons drive everything below */}
      <AccountHero
        balance={account.balance}
        startingBalance={account.startingBalance}
        netDeposits={netDeposits}
        periodPnl={figures.netPnl}
        periodText={
          period === "All" ? "In total" : period === "Today" ? "Today" : `In the last ${period}`
        }
        trades={figures.trades}
        todayPnl={today.realizedPnl}
        picker={
          <div className="bg-surface-raised flex rounded-lg p-0.5" role="tablist">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={period === p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  period === p
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted hover:text-foreground",
                )}
              >
                {p}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,380px)_1fr]">
        <AttentionCard items={now ? todo : []} />
        <OpenPositions positions={account.positions} now={now} />
      </div>

      {/* Prop-firm practice: live tries, how close to the target, room before a limit */}
      <ChallengesCard />

      {/* For mentors: create a class, or open the one you have */}
      <ClassCard />

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,380px)_1fr]">
        <StreakCard account={account} discipline={discipline} />
        <HuntCard />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GoalsCard />
        <TimeSpentCard />
      </div>

      <ReviewRhythmCard />

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,380px)_1fr]">
        <ScoreCard data={score} trend={trend} />

        <div className="flex min-w-0 flex-col gap-4">
          {/* Key numbers */}
          <div className="border-border bg-border grid grid-cols-2 gap-px overflow-hidden rounded-2xl border xl:grid-cols-4">
            <Figure
              label="Win rate"
              value={figures.winRate === undefined ? "-" : `${Math.round(figures.winRate)}%`}
              tip="The share of your trades that made money. Many good traders win less than half their trades and still grow, because their wins are bigger than their losses."
            />
            <Figure
              label="Avg R"
              value={
                figures.avgR === undefined
                  ? "-"
                  : `${figures.avgR >= 0 ? "+" : ""}${figures.avgR.toFixed(2)}R`
              }
              className={figures.avgR === undefined ? "" : pnlClass(figures.avgR)}
              tip="Your average trade measured in R: 1R is what you risked. +0.5R means each trade made half of what it risked, on average."
            />
            <Figure
              label="Profit factor"
              value={
                figures.profitFactor === undefined
                  ? "-"
                  : figures.profitFactor === Infinity
                    ? "No losses"
                    : figures.profitFactor.toFixed(2)
              }
              sub={
                figures.profitFactor !== undefined && figures.profitFactor !== Infinity
                  ? `$${figures.profitFactor.toFixed(2)} won for every $1 lost`
                  : undefined
              }
              tip="It isn't out of anything: it's the money you won divided by the money you lost. 2.63 means you won $2.63 for every $1 you lost. Below 1 you lose money overall, above 1 you make money, and above 1.5 is strong."
            />
            <Figure
              label="Time in trade"
              value={figures.trades ? formatDuration(figures.timeAvg) : "-"}
              tip={
                figures.trades
                  ? `How long your trades stayed open, on average. All together: ${formatDuration(figures.timeTotal)} in this period.${
                      figures.timeWinAvg && figures.timeLossAvg
                        ? ` Winners ${formatDuration(figures.timeWinAvg)}, losers ${formatDuration(figures.timeLossAvg)}${figures.timeLossAvg > figures.timeWinAvg * 1.5 ? ": you hold losers longer than winners, a common habit worth watching." : "."}`
                        : ""
                    }`
                  : "How long your trades stayed open, on average."
              }
            />
          </div>

          {/* Balance */}
          <section className="border-border bg-surface flex flex-1 flex-col rounded-2xl border p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="font-semibold">Balance</h2>
              <span className={cn("money text-sm tabular-nums", pnlClass(figures.netPnl))}>
                {figures.trades ? signed(figures.netPnl) : ""}
              </span>
            </div>
            {now ? <BalanceChart points={curve} /> : <div className="min-h-56 flex-1" />}
          </section>
        </div>
      </div>

      {/* Three across on wide screens; on tablet-width screens two, with recent trades below. */}
      {now > 0 && !accounts.list.find((x) => x.id === accounts.active)?.imported && (
        <ReadyCard
          checks={allChecks}
          startingBalance={account.startingBalance}
          accounts={accounts.list}
          now={now}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <TodayPanel account={account} plan={activePlan} ticked={ticked} limits={limits} now={now} />
        <RuleBreaks
          data={periodBreaks}
          trades={inPeriod.length}
          streak={streak}
          gap={executionGap(inPeriod as MirrorTrade[])}
        />
        <RecentTrades trades={inPeriod} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(300px,380px)]">
        <SideCard trades={inPeriod} />
        {/* All trades, not the period: the same numbers as Mirror's hours. */}
        <div className="flex flex-col gap-4">
          <BestHoursCard trades={account.closed} />
          <ConsistencyCard trades={account.closed} startingBalance={account.startingBalance} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PatternsCard findings={findings} trades={inPeriod} />
        </div>
        <PnlCalendar trades={account.closed} startingBalance={account.startingBalance} now={now} />
      </div>
    </div>
  );
}

function TodayPanel({
  account,
  plan: activePlan,
  ticked,
  limits,
  now,
}: {
  account: PaperState;
  plan: Plan | undefined;
  ticked: number;
  limits: ReturnType<typeof useDailyLimits>;
  now: number;
}) {
  const today = todayStats(account);
  const risk = activePlan?.risk;
  const streak = lossStreak(account.closed);
  const breakEnd = risk && now ? breakEndsAt(risk, streak, now) : undefined;
  const sessionsOpen = risk && now ? inSessions(now, risk.sessions) : true;
  const tradesPct =
    limits.maxTrades === Infinity ? 0 : Math.min(100, (today.tradesToday / limits.maxTrades) * 100);
  const lossPct =
    limits.lossLimit === Infinity ? 0 : Math.min(100, (today.lossUsed / limits.lossLimit) * 100);
  const atLimit = tradesPct >= 100 || lossPct >= 100;

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Today</h2>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-medium",
            atLimit || breakEnd ? "bg-loss/10 text-loss" : "bg-foreground/[0.06] text-muted",
          )}
        >
          {atLimit ? "Limit reached" : breakEnd ? "On a break" : "Within your rules"}
        </span>
      </div>

      <Meter
        label="Trades"
        value={
          limits.maxTrades === Infinity
            ? `${today.tradesToday} (no limit)`
            : `${today.tradesToday} of ${limits.maxTrades}`
        }
        pct={tradesPct}
      />
      <Meter
        label="Daily loss used"
        value={
          limits.lossLimit === Infinity
            ? `${formatMoney(today.lossUsed)} (no limit)`
            : `${formatMoney(today.lossUsed)} of ${formatMoney(limits.lossLimit)}`
        }
        pct={lossPct}
        danger
      />

      <dl className="mt-4 space-y-2.5 text-sm">
        <Row label="Today's P&L">
          <span className={cn("money tabular-nums", pnlClass(today.realizedPnl))}>
            {signed(today.realizedPnl)}
          </span>
        </Row>
        <Row label="Losses in a row">
          {streak.count}
          {risk?.breakAfterLosses ? (
            <span className="text-muted"> (break at {risk.breakAfterLosses})</span>
          ) : null}
        </Row>
        {breakEnd && (
          <Row label="Break ends">
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              {new Date(breakEnd).toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </Row>
        )}
        <Row label="Your trading hours">
          {!risk || risk.sessions.length === 0
            ? "Any time"
            : `${risk.sessions.join(", ")} · ${sessionsOpen ? "open now" : "closed now"}`}
        </Row>
      </dl>

      <div className="border-border mt-4 border-t pt-4">
        {activePlan ? (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <ShieldCheck className="text-brand-ink size-4 shrink-0" aria-hidden />
              <span className="truncate">
                <span className="font-medium">{activePlan.name}</span>
                <span className="text-muted">
                  {" "}
                  · {ticked}/{activePlan.criteria.length} boxes ticked
                </span>
              </span>
            </span>
            <Link
              href="/trade"
              className="text-brand-ink flex shrink-0 items-center gap-1 font-medium"
            >
              Trade <ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : (
          <Link href="/plan" className="text-brand-ink flex items-center gap-1 text-sm font-medium">
            Pick a plan in Strategy <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
    </section>
  );
}

function Figure({
  label,
  value,
  className,
  tip,
  sub,
}: {
  label: string;
  value: string;
  className?: string;
  tip?: string;
  /** A plain line under the number ("$2.63 won for every $1 lost"). */
  sub?: string;
}) {
  return (
    <div className="bg-surface p-4">
      <p className="text-muted flex items-center gap-1 text-xs">
        {label}
        {tip && <InfoTip title={label}>{tip}</InfoTip>}
      </p>
      <p className={cn("mt-1.5 text-lg font-semibold tracking-tight tabular-nums", className)}>
        {value}
      </p>
      {sub && <p className="text-muted mt-0.5 text-[11.5px] leading-snug">{sub}</p>}
    </div>
  );
}

function Meter({
  label,
  value,
  pct,
  danger,
}: {
  label: string;
  value: string;
  pct: number;
  danger?: boolean;
}) {
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted">{label}</span>
        <span className={cn("font-medium tabular-nums", danger && "money")}>{value}</span>
      </div>
      <div className="bg-foreground/[0.08] mt-1.5 h-1.5 overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700",
            danger && pct >= 100 ? "bg-loss" : "bg-brand",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function RuleBreaks({
  data,
  trades,
  streak,
  gap,
}: {
  data: { id: string; label: string; count: number }[];
  trades: number;
  streak: { current: number; best: number };
  /** Planned reward against what you kept on winners (Mirror's "Plan against action"). */
  gap: ExecutionGap | null;
}) {
  const top = data[0]?.count ?? 1;
  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <h2 className="flex items-center gap-1.5 font-semibold">
        Rule breaks
        <InfoTip title="Rule breaks">
          Trades in this period that broke one of your guardrails when they opened, checked with the
          same rules the Trade screen uses (each trade is checked against the plan it was taken
          under).
        </InfoTip>
      </h2>
      {trades === 0 ? (
        <p className="text-muted mt-4 text-sm">No trades in this period.</p>
      ) : data.length === 0 ? (
        <div className="mt-4 flex items-start gap-2.5 text-sm">
          <CircleCheck className="text-brand-ink mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-medium">No rule breaks.</span>{" "}
            <span className="text-muted">
              All {trades} trade{trades === 1 ? "" : "s"} stayed inside your guardrails.
            </span>
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.map((r) => (
            <li key={r.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{r.label}</span>
                <span className="font-medium tabular-nums">{r.count}x</span>
              </div>
              <div className="bg-foreground/[0.08] mt-1.5 h-1.5 overflow-hidden rounded-full">
                <div
                  className="bg-loss/70 h-full rounded-full"
                  style={{ width: `${(r.count / top) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {gap && (
        <p className="mt-4 text-[13px] leading-snug">
          <span className="font-medium">Plan against action: </span>
          <span className="text-muted">
            on winners you kept{" "}
            <span className="text-foreground tabular font-semibold">
              {Math.round(gap.share * 100)}%
            </span>{" "}
            of the reward you planned ({gap.keptR.toFixed(1)}R of {gap.plannedR.toFixed(1)}R).{" "}
          </span>
          <Link href="/mirror" className="text-brand-ink font-medium hover:underline">
            See it in Mirror
          </Link>
        </p>
      )}
      <div className="mt-auto pt-4">
        <div className="border-border flex items-center gap-2.5 border-t pt-4 text-sm">
          <span className="bg-brand/[0.12] grid size-8 shrink-0 place-items-center rounded-lg">
            <Flame className="text-brand-ink size-4" aria-hidden />
          </span>
          <p className="leading-snug">
            <span className="font-semibold tabular-nums">
              {streak.current} trading day{streak.current === 1 ? "" : "s"}
            </span>{" "}
            <span className="text-muted">
              in a row inside your rules
              {streak.best > streak.current ? ` · best ${streak.best}` : ""}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

function RecentTrades({ trades }: { trades: ClosedTrade[] }) {
  const recent = [...trades].sort((a, b) => b.closedAt - a.closedAt).slice(0, 6);
  return (
    <section className="border-border bg-surface rounded-2xl border p-5 md:col-span-2 xl:col-span-1">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Recent trades</h2>
        <Link
          href="/journal"
          className="text-brand-ink flex items-center gap-1 text-sm font-medium"
        >
          Journal <ArrowRight className="size-3.5" />
        </Link>
      </div>
      {recent.length === 0 ? (
        <p className="text-muted mt-4 text-sm">No trades in this period.</p>
      ) : (
        <ul className="-mx-2 mt-3">
          {recent.map((t) => {
            const r = resultR(t);
            return (
              <li key={t.id}>
                <Link
                  href={`/journal/${t.id}`}
                  className="hover:bg-foreground/[0.04] flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm transition-colors"
                >
                  <span className="min-w-0">
                    <span className="font-medium">
                      {marketInfo(t.symbol)?.displayName ?? t.symbol}
                    </span>{" "}
                    <span className="text-muted">
                      {t.side === "buy" ? "Buy" : "Sell"} ·{" "}
                      {new Date(t.closedAt).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      · {formatDuration(t.closedAt - t.openedAt)}
                    </span>
                  </span>
                  <span className={cn("money shrink-0 text-right tabular-nums", pnlClass(t.pnl))}>
                    {signed(t.pnl)}
                    {r !== 0 && (
                      <span className="text-muted ml-1.5 text-xs">
                        {r > 0 ? "+" : ""}
                        {r.toFixed(1)}R
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
