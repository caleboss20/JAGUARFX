"use client";
/**
 * Three more Mirror cards, all from your own closed trades:
 *
 *   Your hours       a 24-hour strip: green hours made money, red lost it
 *   Sunday letter    the week in four lines: one thing done well, one to
 *                    fix, one rule to try, and how last week's rule went
 *   Two-week test    try one rule for 14 days and see before vs during
 *
 * Advice only: nothing here ever blocks a trade.
 */
import { useEffect, useState } from "react";
import { FlaskConical, Mail } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { habits, strengths, type MirrorReview, type MirrorTrade } from "../mirror";
import { bestWorst, hourRange, hourStats } from "../hours";

const DAY = 86_400_000;
const EXP_KEY = "jaguar-experiment";
const EXP_DAYS = 14;

type Experiment = { habit: string; rule: string; startedAt: number };

function readExp(): Experiment | null {
  try {
    return JSON.parse(localStorage.getItem(EXP_KEY) ?? "null");
  } catch {
    return null;
  }
}

const net = (ts: MirrorTrade[]) => ts.reduce((a, t) => a + t.pnl, 0);
const winPct = (ts: MirrorTrade[]) =>
  ts.length ? Math.round((ts.filter((t) => t.pnl > 0).length / ts.length) * 100) : 0;

export function MirrorExtras({
  trades,
  reviews,
  now,
}: {
  trades: MirrorTrade[];
  reviews: Record<string, MirrorReview>;
  now: number;
}) {
  const [exp, setExp] = useState<Experiment | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device
    setExp(readExp());
  }, []);
  const save = (e: Experiment | null) => {
    if (e) localStorage.setItem(EXP_KEY, JSON.stringify(e));
    else localStorage.removeItem(EXP_KEY);
    setExp(e);
  };

  return (
    <>
      <Hours trades={trades} now={now} />
      <SundayLetter trades={trades} reviews={reviews} now={now} exp={exp} />
      <TwoWeekTest trades={trades} reviews={reviews} now={now} exp={exp} save={save} />
    </>
  );
}

function Hours({ trades, now }: { trades: MirrorTrade[]; now: number }) {
  const stats = hourStats(trades);
  const bw = bestWorst(stats);
  const max = Math.max(1, ...stats.map((s) => Math.abs(s.pnl)));
  const hourNow = new Date(now).getHours();
  return (
    <section id="your-hours" className="mt-8 scroll-mt-4">
      <h2 className="text-[17px] font-semibold tracking-tight">Your hours</h2>
      <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
        Results by the hour you opened the trade, in your own time. Green made money, red lost it.
      </p>
      <div className="border-border bg-surface rounded-xl border p-4">
        <div className="grid grid-cols-12 gap-1 sm:grid-cols-24">
          {stats.map((s) => (
            <div
              key={s.hour}
              title={`${hourRange(s.hour)}: ${s.trades} trades, ${s.wins} won, ${formatMoney(s.pnl)}`}
              className={cn(
                "flex h-14 flex-col items-center justify-end rounded-md border",
                s.hour === hourNow ? "border-brand" : "border-transparent",
              )}
            >
              <span
                className={cn(
                  "w-full rounded-sm",
                  s.trades === 0 ? "bg-border" : s.pnl >= 0 ? "bg-profit" : "bg-loss",
                )}
                style={{
                  height: s.trades ? `${Math.max(12, (Math.abs(s.pnl) / max) * 100)}%` : "4px",
                  opacity: s.trades ? 0.85 : 1,
                }}
              />
              <span className="text-muted mt-1 text-[10px] tabular-nums">{s.hour}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[13.5px] leading-6">
          {bw ? (
            <>
              {bw.best[0] && (
                <>
                  Your best hour: <b>{hourRange(bw.best[0].hour)}</b> ({bw.best[0].wins} of{" "}
                  {bw.best[0].trades} won, {formatMoney(bw.best[0].pnl)}).{" "}
                </>
              )}
              {bw.worst[0] && (
                <>
                  Your worst: <b>{hourRange(bw.worst[0].hour)}</b> ({bw.worst[0].wins} of{" "}
                  {bw.worst[0].trades} won, {formatMoney(bw.worst[0].pnl)}).
                </>
              )}
            </>
          ) : (
            <span className="text-muted">
              Needs at least 3 trades in two different hours to say which hours suit you.
            </span>
          )}
        </p>
      </div>
    </section>
  );
}

function SundayLetter({
  trades,
  reviews,
  now,
  exp,
}: {
  trades: MirrorTrade[];
  reviews: Record<string, MirrorReview>;
  now: number;
  exp: Experiment | null;
}) {
  const week = trades.filter((t) => t.closedAt > now - 7 * DAY);
  const pool = week.length >= 5 ? week : trades.filter((t) => t.closedAt > now - 30 * DAY);
  const good = strengths(pool, reviews)[0];
  const fix = habits(pool, reviews)[0];
  const sunday = new Date(now).getDay() === 0;
  const lines: { label: string; text: string }[] = [];
  lines.push({
    label: "This week",
    text: week.length
      ? `${week.length} trades, ${winPct(week)}% won, ${formatMoney(net(week))} in all.`
      : "No closed trades this week.",
  });
  if (good) lines.push({ label: "You did well", text: `${good.title} ${good.evidence}` });
  if (fix) lines.push({ label: "To fix", text: fix.title });
  if (fix) lines.push({ label: "A rule to try", text: fix.tip });
  if (exp) {
    const during = trades.filter((t) => t.openedAt >= exp.startedAt);
    const still = habits(during, reviews).some((h) => h.id === exp.habit);
    lines.push({
      label: "Your rule",
      text: `"${exp.rule}" — ${during.length} trades since you started. ${
        during.length < 5
          ? "Too few trades to judge yet."
          : still
            ? "The habit still shows up. Keep going."
            : "The habit no longer shows up. It's working."
      }`,
    });
  }
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
        <Mail className="text-brand size-4" />{" "}
        {sunday ? "Your Sunday letter" : "Your weekly letter"}
      </h2>
      <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
        Read it on Sunday, before the new week. Written from your last 7 days of trades.
      </p>
      <div className="border-border bg-surface rounded-xl border p-5">
        <dl className="space-y-3">
          {lines.map((l) => (
            <div key={l.label} className="grid gap-1 sm:grid-cols-[9rem_1fr]">
              <dt className="text-muted text-[12.5px] font-semibold tracking-wide uppercase">
                {l.label}
              </dt>
              <dd className="text-[14px] leading-6">{l.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function TwoWeekTest({
  trades,
  reviews,
  now,
  exp,
  save,
}: {
  trades: MirrorTrade[];
  reviews: Record<string, MirrorReview>;
  now: number;
  exp: Experiment | null;
  save: (e: Experiment | null) => void;
}) {
  const list = habits(trades, reviews);
  const [custom, setCustom] = useState("");

  if (!exp) {
    return (
      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          <FlaskConical className="text-brand size-4" /> Try one rule for two weeks
        </h2>
        <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
          Pick one rule, keep it for {EXP_DAYS} days, then see your trades before and during.
        </p>
        <div className="border-border bg-surface space-y-2 rounded-xl border p-4">
          {list.slice(0, 4).map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => save({ habit: h.id, rule: h.tip, startedAt: now })}
              className="border-border hover:border-brand w-full rounded-lg border px-3 py-2.5 text-left text-[13.5px]"
            >
              <span className="font-semibold">{h.tip}</span>
              <span className="text-muted block text-[12.5px]">Because: {h.title}</span>
            </button>
          ))}
          <div className="flex gap-2">
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Or write your own rule, e.g. No trades before 10:00"
              className="border-border bg-surface focus:border-brand h-10 min-w-0 flex-1 rounded-lg border px-3 text-[13.5px] outline-none"
            />
            <button
              type="button"
              disabled={!custom.trim()}
              onClick={() => save({ habit: "custom", rule: custom.trim(), startedAt: now })}
              className="bg-brand h-10 rounded-lg px-4 text-[13.5px] font-semibold text-white disabled:opacity-45"
            >
              Start
            </button>
          </div>
        </div>
      </section>
    );
  }

  const end = exp.startedAt + EXP_DAYS * DAY;
  const before = trades.filter(
    (t) => t.openedAt < exp.startedAt && t.openedAt >= exp.startedAt - EXP_DAYS * DAY,
  );
  const during = trades.filter((t) => t.openedAt >= exp.startedAt && t.openedAt < end);
  const daysLeft = Math.max(0, Math.ceil((end - now) / DAY));
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
        <FlaskConical className="text-brand size-4" /> Your two-week rule
      </h2>
      <div className="border-border bg-surface mt-3 rounded-xl border p-4">
        <p className="text-[15px] font-semibold">&ldquo;{exp.rule}&rdquo;</p>
        <p className="text-muted mt-0.5 text-[12.5px]">
          {daysLeft
            ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left.`
            : "Two weeks done. Here's how it went."}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Col title="Two weeks before" ts={before} />
          <Col title="During" ts={during} />
        </div>
        <button
          type="button"
          onClick={() => save(null)}
          className="text-muted hover:text-foreground mt-3 text-[13px] font-medium underline"
        >
          {daysLeft ? "Stop this test" : "Finish and pick another"}
        </button>
      </div>
    </section>
  );
}

function Col({ title, ts }: { title: string; ts: MirrorTrade[] }) {
  return (
    <div className="bg-surface-raised rounded-lg p-3">
      <p className="text-muted text-[12px] font-semibold uppercase">{title}</p>
      <p className="mt-1 text-[14px] tabular-nums">
        {ts.length} trades · {winPct(ts)}% won ·{" "}
        <span className={net(ts) >= 0 ? "text-profit" : "text-loss"}>{formatMoney(net(ts))}</span>
      </p>
    </div>
  );
}
