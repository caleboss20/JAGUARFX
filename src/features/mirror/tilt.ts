/**
 * Tilt: trading on emotion after a loss. A score per day and per week, from
 * 0 (calm) to 100 (full tilt), with the moments behind it in plain words
 * (Mirror). Pure functions, tested in tilt.test.ts.
 *
 * Three signs, each only counted right after a loss:
 *   - fast re-entry   a new trade opened within 15 minutes of closing a loser
 *   - size jump       risking clearly more than on the trade you just lost
 *   - losing streak   carrying on the same day after two losses in a row
 *
 * The score is a sum of points per sign, capped at 100. It is a mirror, not a
 * verdict: one calm day after a tilted one is progress, and it says so.
 */
import { dayKey } from "@/features/journal/journal-stats";
import { riskUsd } from "@/features/journal/trade-story";
import type { MirrorTrade } from "./mirror";

export type TiltSign = "fast" | "size" | "streak";

/** Minutes after a loss in which a new trade counts as a fast re-entry. */
export const FAST_MINUTES = 15;
/** Risk this many times the losing trade's risk counts as a size jump. */
export const SIZE_JUMP = 1.5;
/** Losses in a row after which carrying on counts. */
export const STREAK_LOSSES = 2;
/** Points each sign adds to the day's score. */
export const SIGN_POINTS: Record<TiltSign, number> = { fast: 30, size: 35, streak: 20 };
export const MAX_TILT = 100;

export type TiltMoment = { sign: TiltSign; tradeId: string; at: number; text: string };

export type TiltDay = { day: string; trades: number; score: number; moments: TiltMoment[] };

const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/** Every tilt moment in your trades, oldest first. */
export function tiltMoments(trades: MirrorTrade[]): TiltMoment[] {
  const byOpen = [...trades].sort((a, b) => a.openedAt - b.openedAt);
  const out: TiltMoment[] = [];
  for (const t of byOpen) {
    // The last trade that closed before this one opened.
    const before = trades
      .filter((p) => p.id !== t.id && p.closedAt <= t.openedAt)
      .sort((a, b) => b.closedAt - a.closedAt);
    const prev = before[0];
    if (!prev || prev.pnl >= 0) continue;
    const minutes = (t.openedAt - prev.closedAt) / 60_000;
    if (minutes <= FAST_MINUTES)
      out.push({
        sign: "fast",
        tradeId: t.id,
        at: t.openedAt,
        text: `Opened a new trade ${Math.max(0, Math.round(minutes))} min after losing ${money(-prev.pnl)}.`,
      });
    const lostRisk = riskUsd(prev);
    const nowRisk = riskUsd(t);
    if (lostRisk > 0 && nowRisk > lostRisk * SIZE_JUMP)
      out.push({
        sign: "size",
        tradeId: t.id,
        at: t.openedAt,
        text: `Risked ${money(nowRisk)} right after a loss where you risked ${money(lostRisk)}: ${(nowRisk / lostRisk).toFixed(1)} times as much.`,
      });
    // Losses in a row, the same day, just before this trade.
    let row = 0;
    for (const p of before) {
      if (p.pnl >= 0 || dayKey(p.closedAt) !== dayKey(t.openedAt)) break;
      row += 1;
    }
    if (row >= STREAK_LOSSES)
      out.push({
        sign: "streak",
        tradeId: t.id,
        at: t.openedAt,
        text: `Kept trading after ${row} losses in a row that day.`,
      });
  }
  return out;
}

/** One day's score from its moments. */
function scoreOf(moments: TiltMoment[]): number {
  return Math.min(
    MAX_TILT,
    moments.reduce((s, m) => s + SIGN_POINTS[m.sign], 0),
  );
}

/** A score for each of the last `days` days (oldest first), quiet days included. */
export function tiltDays(trades: MirrorTrade[], now: number, days = 7): TiltDay[] {
  const moments = tiltMoments(trades);
  const out: TiltDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(now - i * 86_400_000);
    const mine = moments.filter((m) => dayKey(m.at) === day);
    out.push({
      day,
      trades: trades.filter((t) => dayKey(t.openedAt) === day).length,
      score: scoreOf(mine),
      moments: mine,
    });
  }
  return out;
}

/** The week's score: the average over the days you traded (0 with no trading days). */
export function weekTilt(days: TiltDay[]): number {
  const traded = days.filter((d) => d.trades > 0);
  if (!traded.length) return 0;
  return Math.round(traded.reduce((s, d) => s + d.score, 0) / traded.length);
}

/** Up to this score, a day counts as calm. */
export const CALM_UP_TO = 20;
/** From this score, a day counts as on tilt. */
export const TILT_FROM = 60;

/** The week in one honest sentence. */
export function tiltLine(days: TiltDay[]): string {
  const traded = days.filter((d) => d.trades > 0);
  if (!traded.length) return "No trades in the last 7 days.";
  const tilted = traded.filter((d) => d.score >= TILT_FROM).length;
  const calm = traded.filter((d) => d.score <= CALM_UP_TO).length;
  const last = traded[traded.length - 1];
  if (tilted === 0 && calm === traded.length)
    return `Calm on all ${traded.length} days you traded. Losses didn't push you into the next trade.`;
  const tiltedWords = `${tilted} of your ${traded.length} trading days were on tilt`;
  if (last.score <= CALM_UP_TO && tilted > 0)
    return `${tiltedWords}, but your last trading day was calm. That's the habit to keep.`;
  if (tilted > 0)
    return `${tiltedWords}. After a loss, stop and wait ${FAST_MINUTES} minutes before anything else.`;
  return `Some signs of tilt this week, none severe. Watch the moments below.`;
}
