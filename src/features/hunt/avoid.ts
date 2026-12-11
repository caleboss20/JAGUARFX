/**
 * Setups to avoid: a moment where you lost, so Hunt warns you when it shows
 * up again. The setup's direction is the way price went after (as for every
 * Hunt setup); the trade you lost was the other way. Each warning then runs
 * Hunt's usual shadow trade in the setup's direction:
 *
 *   shadow reached its target   price did the same again: the warning was right
 *   shadow hit its stop         price went your old way: the warning was wrong
 *
 * and is set against what you did: no trade that way on that market (you
 * listened), or a trade anyway (and how it ended).
 */
import type { Bar, HuntMatch, HuntSetup } from "./hunt";

/** A trade from your paper account, as much as is needed here. */
export type YourTrade = {
  symbol: string;
  side: "buy" | "sell";
  openedAt: number;
  /** Closed trades only. */
  pnl?: number;
};

export type AvoidVerdict =
  /** You listened, and it would have lost: a loss saved. */
  | "saved"
  /** You listened, but it would have won this time. */
  | "missed-win"
  /** You traded it anyway and lost. */
  | "lost-anyway"
  /** You traded it anyway and won. */
  | "won-anyway"
  /** Price went nowhere, or it isn't decided yet. */
  | "open";

/** The trade you lost on: the other way from the setup's move. */
export const badSide = (setup: Pick<HuntSetup, "direction">): "buy" | "sell" =>
  setup.direction === "long" ? "sell" : "buy";

/** What became of one warning. `windowMs`: how long after it a trade still counts. */
export function avoidVerdict(
  match: HuntMatch,
  setup: Pick<HuntSetup, "direction">,
  trades: YourTrade[],
  windowMs: number,
): { verdict: AvoidVerdict; trade?: YourTrade } {
  const trade = trades.find(
    (t) =>
      t.symbol === match.symbol &&
      t.side === badSide(setup) &&
      t.openedAt >= match.firedAt &&
      t.openedAt <= match.firedAt + windowMs,
  );
  if (trade) {
    if (trade.pnl === undefined) return { verdict: "open", trade };
    return { verdict: trade.pnl < 0 ? "lost-anyway" : "won-anyway", trade };
  }
  if (match.outcome === "win") return { verdict: "saved" };
  if (match.outcome === "loss") return { verdict: "missed-win" };
  return { verdict: "open" };
}

export type AvoidRecord = {
  warnings: number;
  saved: number;
  missedWin: number;
  lostAnyway: number;
  wonAnyway: number;
  /** Money you lost trading it after a warning. */
  lostUsd: number;
  /** Warnings whose shadow trade finished (target or stop). */
  decided: number;
  /** How many of those the warning got right. */
  right: number;
  /** right / decided, 0-1; undefined before any is decided. */
  accuracy?: number;
};

export function avoidRecord(
  matches: HuntMatch[],
  setup: Pick<HuntSetup, "direction">,
  trades: YourTrade[],
  windowMs: number,
): AvoidRecord {
  const rec: AvoidRecord = {
    warnings: matches.length,
    saved: 0,
    missedWin: 0,
    lostAnyway: 0,
    wonAnyway: 0,
    lostUsd: 0,
    decided: 0,
    right: 0,
  };
  for (const m of matches) {
    const { verdict, trade } = avoidVerdict(m, setup, trades, windowMs);
    if (verdict === "saved") rec.saved++;
    if (verdict === "missed-win") rec.missedWin++;
    if (verdict === "lost-anyway") {
      rec.lostAnyway++;
      rec.lostUsd += -(trade?.pnl ?? 0);
    }
    if (verdict === "won-anyway") rec.wonAnyway++;
    if (m.outcome === "win" || m.outcome === "loss") {
      rec.decided++;
      if (m.outcome === "win") rec.right++;
    }
  }
  if (rec.decided) rec.accuracy = rec.right / rec.decided;
  return rec;
}

/** "Right 2 of 3 times (67%). You listened and dodged 1 loss. ..." */
export function avoidLine(rec: AvoidRecord): string | undefined {
  if (!rec.warnings) return undefined;
  const times = (n: number) => `${n} time${n === 1 ? "" : "s"}`;
  const parts = [
    rec.accuracy === undefined
      ? `Warned you ${times(rec.warnings)}; none decided yet.`
      : `Right ${rec.right} of ${rec.decided} times (${Math.round(rec.accuracy * 100)}%).`,
  ];
  if (rec.saved)
    parts.push(`You listened and dodged ${rec.saved} loss${rec.saved === 1 ? "" : "es"}.`);
  if (rec.lostAnyway)
    parts.push(
      `You traded it anyway ${times(rec.lostAnyway)} and lost $${rec.lostUsd.toFixed(2)}.`,
    );
  if (rec.wonAnyway) parts.push(`You traded it anyway and won ${times(rec.wonAnyway)}.`);
  if (rec.missedWin) parts.push(`It would have worked ${times(rec.missedWin)}.`);
  return parts.join(" ");
}

/**
 * Where price went last time, after the moment you lost: the furthest move
 * against your trade within the candles kept, in percent.
 */
export function lastTimeMove(setup: Pick<HuntSetup, "bars" | "at" | "direction">): number | null {
  const at = setup.bars[setup.at];
  const after: Bar[] = setup.bars.slice(setup.at + 1);
  if (!at || !after.length) return null;
  const far =
    setup.direction === "long"
      ? Math.max(...after.map((b) => b.h))
      : Math.min(...after.map((b) => b.l));
  return Math.round((Math.abs(far - at.c) / at.c) * 10000) / 100;
}
