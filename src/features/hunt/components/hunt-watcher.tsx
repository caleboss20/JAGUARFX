"use client";
/**
 * Hunt's lookout, on every page of the app (it sits in the platform layout).
 * For each market + timeframe you've remembered a setup on, it checks every
 * freshly CLOSED candle. When the chart plays out one of your setups again:
 * the alert sound, a desktop notification, and a card "There's prey out
 * there." with your moment (Then) next to the chart right now (Now).
 *
 * A website can't watch charts once it's closed, so Hunt watches while
 * Jaguar is open in a tab.
 */
import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { bucketStart, intervalSpec, marketInfo } from "@/features/market/symbols";
import { alertForPrice, stopAlarm, unlockSoundOnFirstTouch } from "@/features/trade/alerts";
import {
  DEFAULT_MIN_RR,
  huntLevels,
  learnedMin,
  matchSetup,
  pastReward,
  resolveShadow,
  setupRecord,
  trustLine,
  sideWords,
  whyQuiet,
  worthLine,
  type Bar,
  type HuntMatch,
  type HuntSetup,
} from "../hunt";
import {
  addMatches,
  getHunt,
  HUNT_MIN_LIKELY_PREF,
  HUNT_MIN_RR_PREF,
  HUNT_TREND_PREF,
  setMatchOutcome,
  setMatchStatus,
  useHunt,
} from "../hunt-store";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { higherTimeframe, trendLine, trendOf, type Trend } from "../timeframes";
import { huntStory } from "../hunt-story";
import { useHuntStop } from "../use-hunt-stop";
import { MiniCandles } from "./mini-candles";
import { avoidLine, avoidRecord, badSide, lastTimeMove } from "../avoid";
import { avoidRecordFor } from "../use-avoid-record";
import { dailyLimits, usePaperAccount } from "@/features/trade/paper-engine";

/** Risk per trade used for "what it was worth" when your plan sets none (1%). */
const FALLBACK_RISK_PCT = 1;

/** Your usual risk in dollars: your plan's risk per trade on your balance. */
export function usualRiskUsd(balance: number, startingBalance: number): number {
  const pct = dailyLimits(startingBalance).maxRiskPercent;
  return (balance * (pct > 0 && pct < 100 ? pct : FALLBACK_RISK_PCT)) / 100;
}

const TICK_MS = 15_000;
const SHOW_MS = 120_000;

/** Timeframes Hunt can watch: Binance's own candles, 1 minute or longer. */
export const watchable = (interval: string) => {
  const spec = intervalSpec(interval);
  return !!spec && spec.factor === 1 && !spec.months && spec.ms >= 60_000;
};

export const matchHref = (m: HuntMatch) => `/hunt?match=${encodeURIComponent(m.id)}`;

export function preyTitle(s: HuntSetup) {
  const name = marketInfo(s.symbol)?.displayName ?? s.symbol;
  return `${name} ${intervalSpec(s.interval)?.label ?? s.interval}`;
}

type Row = [number, string, string, string, string, string];

async function closedBars(symbol: string, interval: string, ms: number): Promise<Bar[]> {
  const spec = intervalSpec(interval)!;
  const rows = await fetchKlines<Row>(klinesUrl(symbol, spec.api, { limit: 80 }));
  const now = Date.now();
  return rows
    .filter((r) => r[0] + ms <= now) // only closed candles
    .map(([t, o, h, l, c]) => ({ t, o: +o, h: +h, l: +l, c: +c }));
}

export function HuntWatcher() {
  const { setups, matches, on } = useHunt();
  const account = usePaperAccount();
  const keys = [
    ...new Set(setups.filter((s) => watchable(s.interval)).map((s) => `${s.symbol}|${s.interval}`)),
  ].join(",");
  const [cards, setCards] = useState<{ match: HuntMatch; setup: HuntSetup }[]>([]);
  const [minRR] = useLocalPref<number>(HUNT_MIN_RR_PREF, DEFAULT_MIN_RR);
  const [minLikely] = useLocalPref<number>(HUNT_MIN_LIKELY_PREF, 0);
  const [checkTrend] = useLocalPref<boolean>(HUNT_TREND_PREF, true);
  const { settings: stop } = useHuntStop();
  // Read inside the watching loop without restarting it.
  const prefs = useRef({ minRR, minLikely, checkTrend, stop, riskUsd: 0 });
  const riskUsd = usualRiskUsd(account.balance, account.startingBalance);
  useEffect(() => {
    prefs.current = { minRR, minLikely, checkTrend, stop, riskUsd };
    // The three stop values, not the object (a new object each render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minRR, minLikely, checkTrend, stop.rule, stop.pips, stop.pct, riskUsd]);
  useEffect(() => unlockSoundOnFirstTouch(), []);

  useEffect(() => {
    if (!on || !keys) return;
    const checked = new Map<string, number>(); // key -> candle checked
    // The bigger timeframe's trend, read once per bigger candle.
    const trends = new Map<string, { candle: number; trend?: Trend }>();
    let stopped = false;

    /** The trend of the timeframe this one is checked against, or undefined if unreadable. */
    const higherTrend = async (
      symbol: string,
      interval: string,
    ): Promise<{ label: string; trend: Trend } | undefined> => {
      const higher = higherTimeframe(interval);
      const spec = higher ? intervalSpec(higher) : null;
      if (!higher || !spec?.ms) return undefined;
      const key = `${symbol}|${higher}`;
      const candle = bucketStart(Date.now(), spec.ms);
      let known = trends.get(key);
      if (known?.candle !== candle) {
        // A failed read stays unknown: an unknown trend never blocks an alert.
        const trend = await closedBars(symbol, higher, spec.ms)
          .then(trendOf)
          .catch(() => undefined);
        known = { candle, trend };
        trends.set(key, known);
      }
      return known.trend ? { label: spec.label, trend: known.trend } : undefined;
    };

    const check = async () => {
      for (const key of keys.split(",")) {
        const [symbol, interval] = key.split("|");
        const ms = intervalSpec(interval)!.ms;
        const lastClosed = bucketStart(Date.now(), ms) - ms;
        if (checked.get(key) === lastClosed) continue;
        try {
          const bars = await closedBars(symbol, interval, ms);
          if (stopped || !bars.length) continue;
          checked.set(key, bars.at(-1)!.t);
          // Shadow trades still running on this chart: did they reach target or stop?
          for (const m of getHunt().matches) {
            if (m.symbol !== symbol || m.interval !== interval || m.outcome) continue;
            const setup = getHunt().setups.find((s) => s.id === m.setupId);
            if (!setup) continue;
            const after = bars.filter((b) => b.t > m.time);
            const res =
              m.time < bars[0].t
                ? { outcome: "none" as const, r: 0 }
                : resolveShadow(m, setup.direction, after);
            if (res) setMatchOutcome(m.id, res.outcome, res.r);
          }
          const found: HuntMatch[] = [];
          for (const s of getHunt().setups) {
            if (s.symbol !== symbol || s.interval !== interval) continue;
            const m = matchSetup(s, bars, learnedMin(s, getHunt().matches));
            if (!m) continue;
            const entry = bars.at(-1)!.c;
            const lv = huntLevels(s, bars, entry, prefs.current.stop);
            // Worth a sound and a card? Last time must have gone your minimum
            // reward-to-risk (and, if you asked, the setup must have proved itself).
            const pastR = pastReward(s, prefs.current.stop);
            const rec = setupRecord(getHunt().matches.filter((x) => x.setupId === s.id));
            const { minRR: rr, minLikely: likely, checkTrend: useTrend } = prefs.current;
            // Top-down: a match against the bigger trend is kept quietly.
            const higher = await higherTrend(symbol, interval);
            const quietWhy = whyQuiet({
              setup: s,
              pastR,
              minRR: rr,
              higherTrend: higher?.trend,
              checkTrend: useTrend,
              proof: { minLikely: likely, wins: rec.wins, decided: rec.wins + rec.losses },
            });
            found.push({
              pastR,
              ...(higher ? { higher } : {}),
              ...(quietWhy ? { quiet: true, quietWhy } : {}),
              entry,
              stop: lv.stop,
              target: lv.target,
              id: `hm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              setupId: s.id,
              symbol,
              interval,
              time: bars.at(-1)!.t,
              score: m.score,
              level: m.level,
              bars: bars.slice(-30),
              firedAt: Date.now(),
              status: "new",
            });
          }
          const fresh = addMatches(found);
          for (const match of fresh) {
            // Recorded for the setup's history, but not worth interrupting you for.
            if (match.quiet) continue;
            const setup = getHunt().setups.find((s) => s.id === match.setupId)!;
            const worth = worthLine(match.pastR, prefs.current.riskUsd);
            alertForPrice(
              setup.avoid ? "Careful: a setup you avoid" : "There's prey out there",
              setup.avoid
                ? `${preyTitle(setup)} looks like "${setup.name}", a setup you marked as bad. Think twice before trading it.`
                : `${preyTitle(setup)} just played out your setup "${setup.name}": ${sideWords(setup.direction)}.${worth ? ` ${worth}` : ""}`,
              match.id,
              matchHref(match),
            );
            window.setTimeout(
              () => setCards((c) => c.filter((x) => x.match.id !== match.id)),
              SHOW_MS,
            );
            setCards((c) => [...c, { match, setup }].slice(-3));
          }
        } catch {
          // Network hiccup: try again next tick.
        }
      }
    };
    void check();
    const id = window.setInterval(check, TICK_MS);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [keys, on]);

  if (!cards.length) return null;
  const close = (id: string) => {
    stopAlarm(id);
    setCards((c) => c.filter((x) => x.match.id !== id));
  };
  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[22rem] flex-col gap-2"
    >
      {cards.map(({ match, setup }) => {
        const record = trustLine(
          setupRecord(matches.filter((m) => m.setupId === setup.id && m.id !== match.id)),
        );
        const worth = worthLine(match.pastR, riskUsd);
        const trend = trendLine(setup.direction, match.higher);
        const story = huntStory({
          setup,
          match,
          record: setupRecord(matches.filter((m) => m.setupId === setup.id && m.id !== match.id)),
          riskUsd,
          minRR,
          stop,
        });
        const avoided = avoidLine(
          avoidRecordFor(
            setup,
            matches.filter((m) => m.id !== match.id),
            account,
          ) ?? avoidRecord([], setup, [], 0),
        );
        const moved = setup.avoid ? lastTimeMove(setup) : null;
        return (
          <div
            key={match.id}
            role="alert"
            className="border-border bg-surface animate-fade-up pointer-events-auto rounded-xl border p-3.5 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">
                  {setup.avoid
                    ? "Careful: a setup you avoid."
                    : `There\u2019s prey out there: ${setup.direction === "short" ? "a sell" : "a buy"}.`}
                </p>
                <p className="text-muted mt-0.5 text-[12px] leading-snug">
                  <span className="text-foreground font-medium">{preyTitle(setup)}</span>{" "}
                  {setup.avoid ? (
                    <>
                      looks like &ldquo;{setup.name}&rdquo;, a setup you marked as bad. Think twice
                      before trading it.
                    </>
                  ) : (
                    <>
                      played out your setup &ldquo;{setup.name}&rdquo;. Hunt suggests{" "}
                      <b className="text-foreground">{sideWords(setup.direction)}</b>: last time
                      price went {setup.direction === "short" ? "down" : "up"} after this.
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => close(match.id)}
                aria-label="Close"
                className="text-muted hover:text-foreground -mt-0.5 -mr-0.5 grid size-6 place-items-center rounded"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {setup.image ? (
                <div className="border-border rounded-md border p-1.5">
                  <p className="text-muted px-0.5 text-[10px] font-semibold tracking-wide uppercase">
                    Your picture
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL */}
                  <img src={setup.image} alt="" className="mt-1 h-14 w-full rounded object-cover" />
                </div>
              ) : (
                <Thumb
                  label={setup.avoid ? "Last time" : "Then"}
                  bars={setup.avoid ? setup.bars : setup.bars.slice(0, setup.at + 1)}
                  level={setup.level}
                />
              )}
              <Thumb label="Now" bars={match.bars} level={match.level} />
            </div>
            {setup.avoid ? (
              <p className="text-muted mt-2 text-[11.5px] leading-snug">
                {setup.image ? "The event in your picture." : `${match.score}% alike.`} Last time
                you lost a {badSide(setup) === "buy" ? "long" : "short"}
                {moved !== null &&
                  `: price then went ${moved}% ${setup.direction === "short" ? "down" : "up"}`}
                .{avoided && ` ${avoided}`}
              </p>
            ) : (
              <div className="mt-2 space-y-1 text-[11.5px] leading-snug">
                <p className="text-muted">
                  {setup.image ? "The event in your picture." : `${match.score}% alike.`}
                  {!worth &&
                    setup.movePct !== undefined &&
                    ` Last time price went ${setup.movePct}% ${setup.direction === "short" ? "down" : "up"} after.`}
                </p>
                {worth && <p className="text-foreground tabular font-medium">{worth}</p>}
                {trend && <p className="text-muted">{trend}</p>}
                <p className="text-muted">{story.now[0]}</p>
                <p className="font-medium">{story.summary.split(".")[0]}. Open it to see why.</p>
                {record && <p className="text-muted">{record} Not a guarantee.</p>}
              </div>
            )}
            <div className="mt-2.5 flex gap-2">
              {setup.avoid ? (
                <button
                  type="button"
                  onClick={() => {
                    setMatchStatus(match.id, "let-go");
                    close(match.id);
                  }}
                  className="bg-foreground text-background flex h-8 flex-1 items-center justify-center rounded-md text-xs font-semibold hover:opacity-90"
                >
                  I&apos;ll skip it
                </button>
              ) : (
                <Link
                  href={`/trade?symbol=${encodeURIComponent(match.symbol)}&hunt=${encodeURIComponent(match.id)}`}
                  onClick={() => close(match.id)}
                  title="Opens the chart with the order ready. You still press Place."
                  className="bg-brand text-brand-foreground flex h-8 flex-1 items-center justify-center rounded-md text-xs font-semibold hover:opacity-90"
                >
                  Hunt it
                </Link>
              )}
              <Link
                href={matchHref(match)}
                onClick={() => close(match.id)}
                className="border-border hover:bg-foreground/5 flex h-8 items-center rounded-md border px-3 text-xs font-medium"
              >
                View
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMatchStatus(match.id, "let-go");
                  close(match.id);
                }}
                className="border-border hover:bg-foreground/5 h-8 rounded-md border px-3 text-xs font-medium"
              >
                Not now
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Thumb({ label, bars, level }: { label: string; bars: Bar[]; level?: number }) {
  return (
    <div className="border-border rounded-md border p-1.5">
      <p className="text-muted px-0.5 text-[10px] font-semibold tracking-wide uppercase">{label}</p>
      <div className="mt-1 h-14">
        <MiniCandles bars={bars} at={bars.length - 1} level={level} />
      </div>
    </div>
  );
}
