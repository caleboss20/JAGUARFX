"use client";
/**
 * Broker journal > Overview (/real): your real-money trading at a glance, from
 * the history you imported. Balance (as your broker reports it), the curve,
 * your edge and your leak, the key numbers, and your latest trades. The
 * Journal and Reports in this section go deeper.
 */
import { LocalMoney } from "@/features/currency/use-local-money";
import { ArrowRight, BarChart3, NotebookPen, TrendingDown, TrendingUp, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { useNow } from "@/features/plan/use-now";
import { sessionAt } from "@/features/journal/trade-story";
import { balanceCurve } from "@/features/dashboard/dashboard-stats";
import { BalanceChart } from "@/features/dashboard/components/balance-chart";
import { useAccounts, usePaperAccount } from "@/features/trade/paper-engine";
import {
  groupBy,
  hourLabel,
  hourOf,
  insights,
  overview,
  weekdayOf,
  WEEKDAYS,
  type ReportTrade,
} from "@/features/reports/report-stats";
import { RealAccountPicker } from "./scope";

const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function RealOverview() {
  const account = usePaperAccount();
  const { list, active } = useAccounts();
  const info = list.find((a) => a.id === active);
  const now = useNow();
  const flows = useMemo(() => info?.imported?.cashFlows ?? [], [info]);
  const trades = account.closed as ReportTrade[];

  const data = useMemo(() => {
    const ov = overview(trades, account.startingBalance);
    const tips = insights(
      [
        {
          name: "on",
          groups: groupBy(
            trades,
            (t) => String(weekdayOf(t.openedAt)),
            (k) => WEEKDAYS[Number(k)],
          ),
        },
        {
          name: "at",
          groups: groupBy(
            trades,
            (t) => String(hourOf(t.openedAt)),
            (k) => hourLabel(Number(k)),
          ),
        },
        {
          name: "on",
          groups: groupBy(
            trades,
            (t) => t.symbol,
            (k) => marketInfo(k)?.displayName ?? k,
          ),
        },
        {
          name: "in the",
          groups: groupBy(
            trades,
            (t) => sessionAt(t.openedAt),
            (k) => `${k} session`,
          ),
        },
      ],
      trades.length,
    );
    const latest = [...trades].sort((a, b) => b.closedAt - a.closedAt).slice(0, 8);
    const first = trades.reduce((m, t) => Math.min(m, t.openedAt), Infinity);
    return { ov, tips, latest, first };
  }, [trades, account.startingBalance]);

  const curve = useMemo(
    () => (now ? balanceCurve(account.closed, account.startingBalance, 0, now, flows) : []),
    [account.closed, account.startingBalance, now, flows],
  );
  const netDeposits = flows.reduce((s, f) => s + f.amount, 0);
  const tradingResult = account.balance - account.startingBalance - netDeposits;
  const { ov } = data;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-[22px] font-semibold tracking-tight">Broker journal</h1>
        <p className="text-muted text-[13px]">
          The trades you made at your broker
          {info?.imported ? `, from your ${info.imported.source}` : ""}. Kept apart from your
          practice.
        </p>
        <div className="ml-auto flex items-center gap-2">
          <RealAccountPicker />
          <Link
            href="/real/import"
            className="border-border hover:bg-foreground/5 flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium"
          >
            <Upload className="size-3.5" aria-hidden /> Update with a newer file
          </Link>
        </div>
      </div>

      {/* ---- Balance ---- */}
      <section className="border-border bg-surface mt-4 grid gap-4 rounded-xl border p-5 lg:grid-cols-[18rem_1fr]">
        <div>
          <p className="text-muted text-[12.5px]">Balance</p>
          <p className="mt-1 text-[34px] leading-none font-semibold tracking-tight tabular-nums">
            {formatMoney(account.balance)}
          </p>
          <LocalMoney
            usd={account.balance}
            className="text-muted mt-1 block text-[13px] tabular-nums"
          />
          <p
            className={cn(
              "mt-2 text-[14px] font-semibold tabular-nums",
              tradingResult >= 0 ? "text-profit" : "text-loss",
            )}
          >
            {signed(tradingResult)} from trading
          </p>
          <dl className="text-muted mt-3 space-y-1 text-[12.5px] tabular-nums">
            <div className="flex justify-between gap-3">
              <dt>Started with</dt>
              <dd>{formatMoney(account.startingBalance)}</dd>
            </div>
            {netDeposits !== 0 && (
              <div className="flex justify-between gap-3">
                <dt>{netDeposits > 0 ? "Deposited since" : "Withdrawn since"}</dt>
                <dd>{formatMoney(Math.abs(netDeposits))}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt>Trades</dt>
              <dd>{ov.trades.toLocaleString("en-US")}</dd>
            </div>
            {Number.isFinite(data.first) && (
              <div className="flex justify-between gap-3">
                <dt>Since</dt>
                <dd>{day(data.first)}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className="min-w-0">
          {now ? <BalanceChart points={curve} /> : <div className="min-h-56" />}
        </div>
      </section>

      {/* ---- Edge and leak ---- */}
      {data.tips.length > 0 && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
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

      {/* ---- Key numbers ---- */}
      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi
          label="Win rate"
          value={`${ov.winRate.toFixed(1)}%`}
          sub={`${ov.wins} won, ${ov.losses} lost`}
        />
        <Kpi
          label="Profit factor"
          value={ov.profitFactor === Infinity ? "No losses" : ov.profitFactor.toFixed(2)}
          sub="Won for each $1 lost"
        />
        <Kpi
          label="Expectancy"
          value={signed(ov.expectancy)}
          tone={ov.expectancy}
          sub="One trade, on average"
        />
        <Kpi
          label="Biggest drawdown"
          value={formatMoney(-ov.maxDrawdown)}
          tone={-ov.maxDrawdown}
          sub={`${ov.maxDrawdownPct.toFixed(1)}% from a high`}
        />
      </div>

      <div className="mt-6 grid gap-3 lg:grid-cols-[1fr_20rem]">
        {/* ---- Latest trades ---- */}
        <section className="border-border bg-surface overflow-hidden rounded-xl border">
          <div className="border-border flex items-center justify-between border-b px-4 py-2.5">
            <p className="text-[13px] font-semibold">Latest trades</p>
            <Link href="/real/journal" className="text-brand-ink text-[12.5px] font-medium">
              All your trades
            </Link>
          </div>
          <ul className="divide-border divide-y">
            {data.latest.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/real/journal/${t.id}`}
                  className="hover:bg-foreground/[0.03] flex items-center gap-3 px-4 py-2 text-[13px]"
                >
                  <span className="text-muted w-24 shrink-0 text-[12px] tabular-nums">
                    {day(t.closedAt)}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {marketInfo(t.symbol)?.displayName ?? t.symbol}{" "}
                    <span className="text-muted font-normal capitalize">{t.side}</span>
                  </span>
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      t.pnl >= 0 ? "text-profit" : "text-loss",
                    )}
                  >
                    {signed(t.pnl)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- Go deeper ---- */}
        <div className="space-y-3">
          {[
            {
              href: "/real/journal",
              icon: NotebookPen,
              title: "Trades",
              text: "Every broker trade, day by day. Replay any of them on the chart and review it.",
            },
            {
              href: "/real/reports",
              icon: BarChart3,
              title: "Reports",
              text: "Your best hours, markets and setups, your habits, and what your mistakes cost.",
            },
          ].map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="border-border bg-surface hover:bg-foreground/[0.02] flex gap-3 rounded-xl border p-4"
            >
              <c.icon className="text-foreground mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between text-[14px] font-semibold">
                  {c.title} <ArrowRight className="text-muted size-4" aria-hidden />
                </span>
                <span className="text-muted mt-0.5 block text-[12.5px] leading-relaxed">
                  {c.text}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: number;
}) {
  return (
    <div className="border-border bg-surface rounded-xl border p-3">
      <p className="text-muted text-[11.5px]">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-[19px] font-semibold tabular-nums",
          tone !== undefined && tone > 0 && "text-profit",
          tone !== undefined && tone < 0 && "text-loss",
        )}
      >
        {value}
      </p>
      {sub && <p className="text-muted mt-0.5 text-[11.5px]">{sub}</p>}
    </div>
  );
}
