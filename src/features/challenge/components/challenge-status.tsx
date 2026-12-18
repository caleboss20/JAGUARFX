"use client";
/**
 * One challenge's status page (/challenges/[id]): the goals, the balance
 * against the target and the max-loss line, each firm day's result, and the
 * rules again. Same words and numbers the firm uses, in Jaguar's own style.
 */
import Link from "next/link";
import { ArrowLeft, Check, Clock, Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  openNextPhase,
  requestReward,
  rewardNow,
  switchAccount,
  useAccounts,
} from "@/features/trade/paper-engine";
import {
  feeText,
  firmDay,
  leverageText,
  money,
  nextReset,
  type ChallengePreset,
  type Goal,
} from "../rules";
import { useAllChallenges, useSecond, type ChallengeView } from "../use-challenge";
import { StatusTag } from "./challenge-strip";
import { RulesCards } from "./rules-briefing";
import { SafetyStopCard } from "./safety-stop-card";

const when = (t: number) =>
  new Date(t).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function ChallengeStatus({ id }: { id: string }) {
  const all = useAllChallenges();
  const v = all.find((x) => x.info.id === id);
  if (!v)
    return (
      <div className="mx-auto max-w-5xl">
        <BackLink />
        <p className="text-muted mt-6 text-[13px]">
          This challenge isn&apos;t in this browser. Challenges are saved on the device you started
          them on.
        </p>
      </div>
    );
  const phase = v.c.phase === 0 ? "Funded" : `Phase ${v.c.phase} of ${v.preset.steps}`;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted text-[11px] font-medium tracking-wide uppercase">
            {v.preset.firmName} · {phase} · Try {v.c.tryNo}
          </p>
          <h1 className="mt-0.5 text-[20px] font-semibold tracking-tight">
            {v.preset.name} · {money(v.state.startingBalance)}
          </h1>
          <p className="text-muted mt-1 text-[12px]">Started {when(v.c.since)}</p>
        </div>
        <Actions v={v} />
      </div>

      {v.status === "failed" && (
        <div className="bg-loss/10 flex items-start gap-3 rounded-lg p-4 text-[13px]">
          <X className="text-loss mt-0.5 size-4 shrink-0" />
          <div>
            <p className="text-loss font-semibold">
              Failed: {v.c.failRule === "daily" ? "Max daily loss" : "Max loss"} broken
            </p>
            <p className="text-muted mt-0.5">
              {v.c.failedAt ? when(v.c.failedAt) : ""}. Equity reached {money(v.c.failEquity ?? 0)};
              the limit was {money(v.c.failFloor ?? 0)}. Open trades were closed and the account is
              read-only, as at the firm. At {v.preset.firmName} this try would have cost{" "}
              {feeText(v.preset, v.state.startingBalance)}.
            </p>
          </div>
        </div>
      )}
      {v.status === "passed" && (
        <div className="bg-foreground/5 flex items-start gap-3 rounded-lg p-4 text-[13px]">
          <Trophy className="text-brand-ink mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Phase {v.c.phase} passed</p>
            <p className="text-muted mt-0.5">
              {v.c.passedAt ? when(v.c.passedAt) : ""}. Every goal met with {v.check.days} trading
              days.
            </p>
          </div>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {v.check.goals.map((g) => (
          <GoalTile key={g.id} g={g} v={v} />
        ))}
      </section>

      <SafetyStopCard v={v} />

      <section className="grid gap-3 lg:grid-cols-3">
        <div className="border-border bg-surface rounded-lg border p-4 lg:col-span-2">
          <h2 className="text-[13px] font-semibold">Balance</h2>
          <BalanceChart v={v} />
        </div>
        <div className="border-border bg-surface space-y-3 rounded-lg border p-4 text-[12.5px]">
          <h2 className="text-[13px] font-semibold">Account</h2>
          <Row label="Balance" value={money(round(v.state.balance))} />
          <Row label="Equity" value={money(round(v.equity))} />
          <Row label="Open trades" value={String(v.state.positions.length)} />
          {v.status !== "failed" && (
            <>
              <Row label="Today's limit" value={money(v.check.dailyFloor)} />
              <Row
                label={`Max loss line (${v.preset.maxLossType})`}
                value={money(v.check.maxFloor)}
              />
              <ResetRow preset={v.preset} />
            </>
          )}
          <Row label="Leverage" value={leverageText(v.preset)} />
        </div>
      </section>

      {v.status === "funded" && <Rewards v={v} />}

      <DailySummary v={v} />

      <section id="rules" className="scroll-mt-4">
        <h2 className="mb-3 text-[14px] font-semibold">Rules</h2>
        <RulesCards preset={v.preset} size={v.state.startingBalance} />
        <p className="text-muted mt-3 text-[11.5px]">
          Rules as of {v.preset.checked}, from {v.preset.source}. Not affiliated with or endorsed by{" "}
          {v.preset.firmName}. Check the firm&apos;s official page before you pay.
        </p>
      </section>
    </div>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;

function BackLink() {
  return (
    <Link
      href="/challenges"
      className="text-muted hover:text-foreground inline-flex items-center gap-1 text-[12px]"
    >
      <ArrowLeft className="size-3.5" /> All challenges
    </Link>
  );
}

function Actions({ v }: { v: ChallengeView }) {
  const last = v.c.phase === v.preset.steps;
  return (
    <div className="flex flex-wrap gap-2">
      {(v.status === "active" || v.status === "funded") && (
        <Link
          href="/trade"
          onClick={() => switchAccount(v.info.id, { quiet: true })}
          className="bg-foreground text-background flex h-9 items-center rounded-md px-4 text-[12.5px] font-semibold"
        >
          Trade it
        </Link>
      )}
      {v.status === "passed" && !v.c.nextId && (
        <button
          type="button"
          onClick={() => openNextPhase(v.info.id)}
          className="bg-brand text-brand-foreground flex h-9 items-center rounded-md px-4 text-[12.5px] font-semibold"
        >
          {last ? "Open funded account" : `Open Phase ${v.c.phase + 1}`}
        </button>
      )}
      {v.c.nextId && (
        <Link
          href={`/challenges/${v.c.nextId}`}
          className="border-border hover:bg-foreground/5 flex h-9 items-center rounded-md border px-4 text-[12.5px] font-medium"
        >
          {last ? "Funded account" : `Phase ${v.c.phase + 1}`}
        </Link>
      )}
      {v.c.prevId && (
        <Link
          href={`/challenges/${v.c.prevId}`}
          className="border-border hover:bg-foreground/5 flex h-9 items-center rounded-md border px-4 text-[12.5px] font-medium"
        >
          {v.c.phase === 0 ? `Phase ${v.preset.steps}` : `Phase ${v.c.phase - 1}`}
        </Link>
      )}
      {v.status === "failed" && (
        <Link
          href="/challenges"
          className="bg-foreground text-background flex h-9 items-center rounded-md px-4 text-[12.5px] font-semibold"
        >
          Start a new try
        </Link>
      )}
    </div>
  );
}

function GoalTile({ g, v }: { g: Goal; v: ChallengeView }) {
  const share = g.limit > 0 ? Math.min(1, g.used / g.limit) : 0;
  const isLoss = g.id === "daily" || g.id === "max" || g.id === "consistency";
  const big =
    g.id === "days"
      ? `${g.used} / ${g.limit}`
      : g.id === "consistency"
        ? `${g.used}%`
        : isLoss
          ? money(round(Math.max(0, g.limit - g.used)))
          : `${money(round(g.used))}`;
  const small =
    g.id === "days"
      ? "days with a trade opened"
      : g.id === "consistency"
        ? `best day's share of your profit (max ${g.limit}%)`
        : isLoss
          ? `left of ${money(g.limit)}`
          : `of ${money(g.limit)} (balance ${money(v.check.targetBalance ?? 0)})`;
  return (
    <div className="border-border bg-surface rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium">{g.label}</span>
        <StatusTag status={g.status} />
      </div>
      <p className="tabular mt-2 text-[18px] font-semibold">{big}</p>
      <p className="text-muted text-[11px]">{small}</p>
      <div className="bg-surface-raised mt-2 h-1 overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full",
            isLoss ? "bg-loss" : g.id === "target" ? "bg-profit" : "bg-foreground/50",
          )}
          style={{ width: `${share * 100}%` }}
        />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="tabular font-medium">{value}</span>
    </div>
  );
}

function ResetRow({ preset }: { preset: ChallengePreset }) {
  const now = useSecond();
  if (!now) return null;
  const left = Math.max(0, nextReset(now, preset) - now);
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted flex items-center gap-1">
        <Clock className="size-3" /> Day resets in
      </span>
      <span className="tabular font-medium">
        {h}h {String(m).padStart(2, "0")}m
      </span>
    </div>
  );
}

/** Balance after each closed trade, with the target and the max-loss line. */
function BalanceChart({ v }: { v: ChallengeView }) {
  const start = v.state.startingBalance;
  const trades = [...v.state.closed].sort((a, b) => a.closedAt - b.closedAt);
  // Anchored on today's balance and walked back, so fees and partial closes still add up.
  let bal = v.state.balance;
  const points = [bal];
  for (const t of [...trades].reverse()) {
    bal -= t.pnl;
    points.unshift(bal);
  }
  if (v.state.positions.length) points.push(v.equity);
  const target = v.check.targetBalance;
  const floor = v.status === "failed" ? (v.c.failFloor ?? v.check.maxFloor) : v.check.maxFloor;
  const lo = Math.min(...points, floor) - start * 0.005;
  const hi = Math.max(...points, target ?? start) + start * 0.005;
  const W = 600;
  const H = 200;
  const x = (i: number) => (points.length < 2 ? 0 : (i / (points.length - 1)) * W);
  const y = (n: number) => H - ((n - lo) / (hi - lo)) * H;
  const path = points
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`)
    .join(" ");
  if (points.length < 2)
    return (
      <p className="text-muted mt-6 mb-4 text-[12.5px]">
        No trades closed yet. Your balance will show here after the first one.
      </p>
    );
  return (
    <div className="mt-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-48 w-full overflow-visible"
        preserveAspectRatio="none"
      >
        {target !== undefined && (
          <line
            x1={0}
            x2={W}
            y1={y(target)}
            y2={y(target)}
            className="stroke-profit"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <line
          x1={0}
          x2={W}
          y1={y(start)}
          y2={y(start)}
          className="stroke-border"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={0}
          x2={W}
          y1={y(floor)}
          y2={y(floor)}
          className="stroke-loss"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={path}
          fill="none"
          className="stroke-foreground"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="text-muted mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
        {target !== undefined && (
          <span className="flex items-center gap-1.5">
            <span className="border-profit w-4 border-t border-dashed" /> Target {money(target)}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="border-loss w-4 border-t border-dashed" /> Max loss {money(floor)}
        </span>
        <span>{trades.length} trades closed</span>
      </div>
    </div>
  );
}

/** Each firm day (22:00 London, or 00:00 Prague for FTMO): trades and result. */
function DailySummary({ v }: { v: ChallengeView }) {
  const days = new Map<string, { trades: number; pnl: number }>();
  for (const t of v.state.closed) {
    const k = firmDay(t.closedAt, v.preset);
    const d = days.get(k) ?? { trades: 0, pnl: 0 };
    d.trades += 1;
    d.pnl += t.pnl;
    days.set(k, d);
  }
  const rows = [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  if (!rows.length) return null;
  return (
    <section className="border-border bg-surface rounded-lg border">
      <h2 className="border-border border-b px-4 py-3 text-[13px] font-semibold">Daily summary</h2>
      <table className="w-full text-[12.5px]">
        <thead className="text-muted text-left text-[11px]">
          <tr>
            <th className="px-4 py-2 font-medium">Day (ends 22:00 London)</th>
            <th className="px-4 py-2 text-right font-medium">Trades closed</th>
            <th className="px-4 py-2 text-right font-medium">Result</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, d]) => (
            <tr key={k} className="border-border border-t">
              <td className="px-4 py-2">
                {new Date(`${k}T12:00:00Z`).toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })}
              </td>
              <td className="tabular px-4 py-2 text-right">{d.trades}</td>
              <td
                className={cn(
                  "tabular px-4 py-2 text-right font-medium",
                  d.pnl > 0 ? "text-profit" : d.pnl < 0 ? "text-loss" : "",
                )}
              >
                {d.pnl < 0 ? "−" : d.pnl > 0 ? "+" : ""}
                {money(round(Math.abs(d.pnl)))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * Funded: ask for a reward like at the firm. Every 14 days, with profit and
 * every trade closed; the profit is split, your share is written down
 * (practice money, nothing is paid) and the balance goes back to the start.
 */
function Rewards({ v }: { v: ChallengeView }) {
  useSecond();
  const switched = useAccounts().active === v.info.id;
  const r = rewardNow(v.info, v.state);
  const past = v.c.rewards ?? [];
  const total = past.reduce((a, x) => a + x.you, 0);
  if (!r) return null;
  return (
    <section className="border-border bg-surface rounded-2xl border p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">Rewards</h2>
          <p className="text-muted mt-1 text-[13.5px] leading-6">
            Like at {v.preset.firmName}: every 14 days you can take your share of the profit. The
            balance then goes back to {money(v.state.startingBalance)}. Practice money: nothing is
            paid out.
          </p>
        </div>
        {past.length > 0 && (
          <div className="text-right">
            <p className="text-muted text-[12px]">Taken so far</p>
            <p className="tabular text-profit text-[22px] font-semibold">{money(round(total))}</p>
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="text-muted text-[12.5px]">Profit now: {money(r.profit)}</p>
          <div className="mt-2 flex h-11 overflow-hidden rounded-lg text-[13.5px] font-semibold">
            <span
              className="bg-profit flex items-center px-3 whitespace-nowrap text-white"
              style={{ width: `${r.share}%` }}
            >
              You: {money(r.you)}
            </span>
            <span className="bg-surface-raised text-muted flex flex-1 items-center justify-center whitespace-nowrap">
              Firm: {money(r.firm)}
            </span>
          </div>
          {v.preset.feeRefunded && past.length === 0 && (
            <p className="text-muted mt-2 text-[12.5px]">
              Your first reward also brings your {feeText(v.preset, v.state.startingBalance)} fee
              back.
            </p>
          )}
        </div>
        <div className="flex flex-col justify-between gap-3">
          {r.ready ? (
            <p className="text-profit flex items-center gap-2 text-[14px] font-semibold">
              <Check className="size-4" /> Ready to take
            </p>
          ) : (
            <div className="text-[13px] leading-6">
              <p className="font-semibold">Before you can take it:</p>
              <ul className="text-muted mt-1 list-disc pl-5">
                {r.waiting.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <p className="text-muted mt-1 text-[12px]">Next reward day: {when(r.availableAt)}</p>
            </div>
          )}
          <button
            type="button"
            disabled={switched && !r.ready}
            onClick={() => (switched ? requestReward() : switchAccount(v.info.id))}
            className="bg-profit h-11 rounded-lg px-5 text-[14px] font-semibold text-white disabled:opacity-40"
          >
            {switched ? `Take ${money(r.you)}` : "Open this account to take it"}
          </button>
        </div>
      </div>

      {past.length > 0 && (
        <table className="mt-6 w-full text-[13px]">
          <thead>
            <tr className="text-muted border-border border-b text-left">
              <th className="py-2 font-medium">Date</th>
              <th className="py-2 text-right font-medium">Profit</th>
              <th className="py-2 text-right font-medium">Your share</th>
              <th className="py-2 text-right font-medium">You got</th>
            </tr>
          </thead>
          <tbody>
            {past
              .slice()
              .reverse()
              .map((x) => (
                <tr key={x.at} className="border-border border-b last:border-0">
                  <td className="py-2">{when(x.at)}</td>
                  <td className="tabular py-2 text-right">{money(x.profit)}</td>
                  <td className="tabular py-2 text-right">{x.share}%</td>
                  <td className="tabular text-profit py-2 text-right font-semibold">
                    {money(x.you)}
                    {x.feeBack ? ` + ${x.feeBack} fee` : ""}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
