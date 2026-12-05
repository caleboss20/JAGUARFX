/**
 * Mirror: "trading is a reflection of you". Reads your own trades (and your
 * journal answers) and says what it sees, in plain words, with the numbers
 * and what each habit costs you. Pure functions (mirror.test.ts).
 *
 *   habits()    the patterns in your trading: revenge trades, overtrading,
 *               cutting winners, letting losers run, moving stops, size that
 *               jumps around, feelings and broken plans that cost money
 *   strengths() what you do well
 *   traits()    Patience, Discipline, Calm, Consistency, 0 to 100
 *   orderNote() a quiet word before an order that looks like your losers
 *
 * A habit is only named with enough trades behind it (at least 5), so one
 * bad day never becomes "who you are".
 */
import { dayKey } from "@/features/journal/journal-stats";
import { resultR, riskUsd, type StoryTrade } from "@/features/journal/trade-story";

export type MirrorTrade = StoryTrade & { id: string; symbol: string };
export type MirrorReview = {
  followedPlan?: boolean;
  feelingIn?: string;
  mistakes?: string[];
};

export type Habit = {
  id: string;
  /** "You trade again right after a loss." */
  title: string;
  /** The numbers behind it. */
  evidence: string;
  /** Money it cost you (0 when we can't say). */
  cost: number;
  /** One small thing to try. */
  tip: string;
};

export type Strength = { id: string; title: string; evidence: string };

const MIN = 5;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const pct = (n: number) => `${Math.round(n)}%`;
const usd = (n: number) => `$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const winRate = (ts: MirrorTrade[]) =>
  ts.length ? (ts.filter((t) => t.pnl > 0).length / ts.length) * 100 : 0;
const net = (ts: MirrorTrade[]) => sum(ts.map((t) => t.pnl));
const held = (t: MirrorTrade) => Math.max(0, t.closedAt - t.openedAt);
const hasStop = (t: MirrorTrade) => Math.abs(t.entry - (t.initialStopLoss ?? t.stopLoss)) > 0;
const hours = (ms: number) =>
  ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${(ms / 3_600_000).toFixed(1)} h`;

/** Trades opened within 15 minutes of closing a losing trade. */
export function revengeTrades(trades: MirrorTrade[]): Set<string> {
  const byClose = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const byOpen = [...trades].sort((a, b) => a.openedAt - b.openedAt);
  const out = new Set<string>();
  let i = 0;
  let prev: MirrorTrade | undefined;
  for (const t of byOpen) {
    while (i < byClose.length && byClose[i].closedAt <= t.openedAt) prev = byClose[i++];
    if (prev && prev.pnl <= 0 && t.openedAt - prev.closedAt <= 15 * 60_000) out.add(t.id);
  }
  return out;
}

/** Each trade's number within its day (by open time). */
export function nthOfDay(trades: MirrorTrade[]): Map<string, number> {
  const out = new Map<string, number>();
  const count = new Map<string, number>();
  for (const t of [...trades].sort((a, b) => a.openedAt - b.openedAt)) {
    const k = dayKey(t.openedAt);
    const n = (count.get(k) ?? 0) + 1;
    count.set(k, n);
    out.set(t.id, n);
  }
  return out;
}

/** The stop was moved further away than where it started. */
const widened = (t: MirrorTrade) => {
  const start = t.initialStopLoss;
  if (start === undefined || !hasStop(t)) return false;
  return t.side === "buy" ? t.stopLoss < start - 1e-12 : t.stopLoss > start + 1e-12;
};

/** Your patterns, the costliest first. */
export function habits(trades: MirrorTrade[], reviews: Record<string, MirrorReview> = {}): Habit[] {
  const out: Habit[] = [];
  if (trades.length < MIN) return out;
  const allWin = winRate(trades);

  // 1. Revenge trades: straight back in after a loss.
  const rev = revengeTrades(trades);
  const revT = trades.filter((t) => rev.has(t.id));
  if (revT.length >= MIN && net(revT) < 0 && winRate(revT) < allWin) {
    out.push({
      id: "revenge",
      title: "You trade again right after a loss.",
      evidence: `${revT.length} trades opened within 15 minutes of a loss won ${pct(winRate(revT))} of the time (your usual: ${pct(allWin)}) and lost ${usd(net(revT))} in total.`,
      cost: -net(revT),
      tip: "After a losing trade, stand up and wait 15 minutes before the next one.",
    });
  }

  // 2. Overtrading: the 4th trade of the day and later.
  const nth = nthOfDay(trades);
  const late = trades.filter((t) => (nth.get(t.id) ?? 0) >= 4);
  const early = trades.filter((t) => (nth.get(t.id) ?? 0) <= 2);
  if (late.length >= MIN && net(late) < 0 && winRate(late) < winRate(early)) {
    out.push({
      id: "overtrading",
      title: "You keep trading after your best trades of the day are done.",
      evidence: `Your 4th trade of the day and later: ${late.length} trades, ${pct(winRate(late))} won, ${usd(net(late))} lost. Your first two: ${pct(winRate(early))} won.`,
      cost: -net(late),
      tip: "Set a limit of 3 trades a day in your guardrails, and stop there.",
    });
  }

  // 3. Cutting winners short / letting losers run (in R, when you used a stop).
  const withR = trades.filter(hasStop);
  const winsR = withR.filter((t) => t.pnl > 0).map(resultR);
  const lossesR = withR.filter((t) => t.pnl <= 0).map(resultR);
  if (winsR.length >= MIN && lossesR.length >= MIN) {
    const aw = avg(winsR);
    const al = Math.abs(avg(lossesR));
    if (aw < al) {
      // What it would have been if wins averaged as much as losses.
      const avgRisk = avg(withR.map((t) => riskUsd(t)));
      out.push({
        id: "cut-winners",
        title: "You close your winners early.",
        evidence: `Your average win is ${aw.toFixed(2)}R; your average loss is ${al.toFixed(2)}R. You win small and lose big.`,
        cost: Math.max(0, (al - aw) * winsR.length * avgRisk),
        tip: "Set a take profit at least 2 times your risk, and let it work: no closing early unless your plan says so.",
      });
    }
    const big = lossesR.filter((r) => r < -1.2);
    if (big.length >= Math.max(3, Math.ceil(lossesR.length * 0.25))) {
      const bigT = withR.filter((t) => t.pnl <= 0 && resultR(t) < -1.2);
      const avgRisk = avg(bigT.map((t) => riskUsd(t)));
      out.push({
        id: "big-losses",
        title: "Your losses go past your stop loss.",
        evidence: `${big.length} of ${lossesR.length} losing trades lost more than 1.2 times what you planned to risk.`,
        cost: Math.max(0, sum(bigT.map((t) => -resultR(t) - 1)) * avgRisk),
        tip: "Never move your stop further away. Your stop is the most you agreed to lose.",
      });
    }
  }

  // 4. Moving stops away.
  const moved = trades.filter(widened);
  if (moved.length >= 3 && moved.length / trades.length >= 0.1) {
    out.push({
      id: "moved-stops",
      title: "You move your stop loss further away.",
      evidence: `${moved.length} trades (${pct((moved.length / trades.length) * 100)}) had their stop moved away from safety. Those trades: ${pct(winRate(moved))} won, ${net(moved) < 0 ? `${usd(net(moved))} lost` : `${usd(net(moved))} made`}.`,
      cost: Math.max(0, -net(moved)),
      tip: "Once a trade is open, a stop may only move closer to safety. Turn on Apex's rule, or promise it to yourself.",
    });
  }

  // 5. Holding losers longer than winners.
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  if (wins.length >= MIN && losses.length >= MIN) {
    const hw = avg(wins.map(held));
    const hl = avg(losses.map(held));
    if (hl > hw * 1.5 && hl > 10 * 60_000) {
      out.push({
        id: "hold-losers",
        title: "You hold losing trades much longer than winning ones.",
        evidence: `Losing trades stay open ${hours(hl)} on average, winning ones ${hours(hw)}. You hope losers come back, and take winners fast.`,
        cost: 0,
        tip: "Decide your exit before you enter: the stop for a losing trade, the target for a winning one.",
      });
    }
  }

  // 6. Size that jumps around.
  const risks = withR.map((t) => riskUsd(t)).filter((r) => r > 0);
  if (risks.length >= 10) {
    const m = avg(risks);
    const sd = Math.sqrt(avg(risks.map((r) => (r - m) ** 2)));
    const bigSize = withR.filter((t) => riskUsd(t) > m * 1.5);
    if (sd / m > 0.6 && bigSize.length >= 3 && net(bigSize) < 0) {
      out.push({
        id: "size-jumps",
        title: "Your trade size jumps around.",
        evidence: `${bigSize.length} trades risked more than 1.5 times your usual amount, and lost ${usd(net(bigSize))} together.`,
        cost: -net(bigSize),
        tip: "Risk the same % on every trade. Big size on a 'sure thing' is how accounts die.",
      });
    }
  }

  // 7. Feelings that cost money.
  const byFeeling = new Map<string, MirrorTrade[]>();
  for (const t of trades) {
    const f = reviews[t.id]?.feelingIn;
    if (f) byFeeling.set(f, [...(byFeeling.get(f) ?? []), t]);
  }
  const worstFeeling = [...byFeeling.entries()]
    .filter(([, ts]) => ts.length >= MIN && net(ts) < 0)
    .sort((a, b) => net(a[1]) - net(b[1]))[0];
  if (worstFeeling) {
    const [feeling, ts] = worstFeeling;
    const name = feeling.replace(/^\S+\s/, "").toLowerCase();
    out.push({
      id: "feeling",
      title: `You lose money when you trade ${name}.`,
      evidence: `Trades you started feeling ${name}: ${ts.length} trades, ${pct(winRate(ts))} won, ${usd(net(ts))} lost.`,
      cost: -net(ts),
      tip: `When you notice you feel ${name}, close the chart for an hour.`,
    });
  }

  // 8. Breaking your plan.
  const broke = trades.filter((t) => reviews[t.id]?.followedPlan === false);
  const kept = trades.filter((t) => reviews[t.id]?.followedPlan === true);
  if (broke.length >= MIN && net(broke) < 0 && net(broke) < net(kept)) {
    out.push({
      id: "broke-plan",
      title: "Breaking your plan costs you.",
      evidence: `When you broke your plan: ${broke.length} trades, ${pct(winRate(broke))} won, ${usd(net(broke))} lost. When you followed it: ${pct(winRate(kept))} won.`,
      cost: -net(broke),
      tip: "Before every order, tick your plan's checklist. No ticks, no trade.",
    });
  }

  return out.sort((a, b) => b.cost - a.cost);
}

/** What you do well, so the mirror isn't only bad news. */
export function strengths(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview> = {},
): Strength[] {
  const out: Strength[] = [];
  if (trades.length < MIN) return out;
  const stops = trades.filter(hasStop).length / trades.length;
  if (stops >= 0.95)
    out.push({
      id: "stops",
      title: "You always use a stop loss.",
      evidence: `${pct(stops * 100)} of your trades had one. That's what keeps an account alive.`,
    });
  const rev = revengeTrades(trades);
  if (rev.size / trades.length < 0.05)
    out.push({
      id: "calm",
      title: "You don't chase your losses.",
      evidence: "You almost never jump back in within 15 minutes of a loss.",
    });
  const withR = trades.filter(hasStop);
  const winsR = withR.filter((t) => t.pnl > 0).map(resultR);
  const lossesR = withR.filter((t) => t.pnl <= 0).map(resultR);
  if (winsR.length >= MIN && lossesR.length >= MIN && avg(winsR) >= 1.5 * Math.abs(avg(lossesR)))
    out.push({
      id: "let-run",
      title: "You let your winners run.",
      evidence: `Your average win (${avg(winsR).toFixed(2)}R) is much bigger than your average loss (${Math.abs(avg(lossesR)).toFixed(2)}R).`,
    });
  const reviewed = trades.filter((t) => reviews[t.id]?.followedPlan !== undefined);
  const followed = reviewed.filter((t) => reviews[t.id]?.followedPlan).length;
  if (reviewed.length >= MIN && followed / reviewed.length >= 0.8)
    out.push({
      id: "plan",
      title: "You follow your plan.",
      evidence: `${pct((followed / reviewed.length) * 100)} of the trades you reviewed followed it.`,
    });
  return out;
}

export type Traits = { patience: number; discipline: number; calm: number; consistency: number };

/** Four plain traits, 0 to 100. Null when there are too few trades to say. */
export function traits(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview> = {},
): Traits | null {
  if (trades.length < MIN) return null;
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  // Patience: winners held at least as long as losers, and wins worth at least 1R.
  const hw = avg(wins.map(held));
  const hl = avg(losses.map(held));
  const holdScore = hl > 0 ? Math.min(1, hw / hl) : 1;
  const withR = trades.filter(hasStop);
  const aw = avg(withR.filter((t) => t.pnl > 0).map(resultR));
  const rScore = Math.min(1, aw / 2);
  const patience = clamp((holdScore * 0.5 + rScore * 0.5) * 100);
  // Discipline: a stop on every trade, never moved away, plan followed.
  const stopShare = trades.filter(hasStop).length / trades.length;
  const notMoved = 1 - trades.filter(widened).length / trades.length;
  const reviewed = trades.filter((t) => reviews[t.id]?.followedPlan !== undefined);
  const planShare = reviewed.length
    ? reviewed.filter((t) => reviews[t.id]?.followedPlan).length / reviewed.length
    : 0.7;
  const discipline = clamp((stopShare * 0.35 + notMoved * 0.35 + planShare * 0.3) * 100);
  // Calm: few revenge trades, few 4th-of-the-day trades.
  const rev = revengeTrades(trades).size / trades.length;
  const nth = nthOfDay(trades);
  const late = trades.filter((t) => (nth.get(t.id) ?? 0) >= 4).length / trades.length;
  const calm = clamp(100 - rev * 250 - late * 150);
  // Consistency: risk the same each time.
  const risks = withR.map((t) => riskUsd(t)).filter((r) => r > 0);
  let consistency = 50;
  if (risks.length >= 3) {
    const m = avg(risks);
    const cv = Math.sqrt(avg(risks.map((r) => (r - m) ** 2))) / m;
    consistency = clamp(100 - cv * 100);
  }
  return { patience, discipline, calm, consistency };
}

/** Why each trait has its score, in plain words with your numbers, and how to raise it. */
export type TraitWhy = { why: string; raise: string | null };

export function traitReasons(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview> = {},
): Record<keyof Traits, TraitWhy> | null {
  if (trades.length < MIN) return null;
  const n = trades.length;
  const of = (k: number) => `${k} of your ${n} trades`;
  const time = (ms: number) => {
    const m = Math.round(ms / 60_000);
    return m < 60 ? `${m} min` : `${Math.round((m / 60) * 10) / 10} h`;
  };
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const hw = avg(wins.map(held));
  const hl = avg(losses.map(held));
  const aw = avg(trades.filter((t) => hasStop(t) && t.pnl > 0).map(resultR));
  const shortWins = wins.length > 0 && hl > 0 && hw < hl;
  const smallWins = wins.length > 0 && aw < 2;
  const patience: TraitWhy = {
    why: !wins.length
      ? "No winning trades yet, so there is nothing to hold on to."
      : `Your winners lasted ${time(hw)} on average${losses.length ? `, your losers ${time(hl)}` : ""}. A win made ${Math.round(aw * 10) / 10}R on average (100 here needs 2R).`,
    raise: shortWins
      ? "Give winners at least as long as you give losers: let the target close them."
      : smallWins
        ? "Aim for targets twice as far as your stop, and let price get there."
        : null,
  };

  const noStop = trades.filter((t) => !hasStop(t)).length;
  const moved = trades.filter(widened).length;
  const reviewed = trades.filter((t) => reviews[t.id]?.followedPlan !== undefined);
  const followed = reviewed.filter((t) => reviews[t.id]?.followedPlan).length;
  const discipline: TraitWhy = {
    why: [
      noStop ? `${of(noStop)} had no stop.` : "Every trade had a stop.",
      moved
        ? `On ${moved}, you moved the stop further away.`
        : "You never moved a stop further away.",
      reviewed.length
        ? `You followed your plan on ${followed} of the ${reviewed.length} you reviewed.`
        : "You haven't said in the Journal whether you followed your plan, so that part counts as 70.",
    ].join(" "),
    raise: noStop
      ? "Put a stop on every trade before you place it."
      : moved
        ? "Leave the stop where you put it, or only move it closer."
        : !reviewed.length || followed < reviewed.length
          ? "Review your trades in the Journal and tick “followed my plan” when you did."
          : null,
  };

  const rev = revengeTrades(trades).size;
  const nth = nthOfDay(trades);
  const late = trades.filter((t) => (nth.get(t.id) ?? 0) >= 4).length;
  const calm: TraitWhy = {
    why: `${rev ? `${of(rev)} came within 15 minutes of a loss.` : "None of your trades came straight after a loss."} ${late ? `${late} ${late === 1 ? "was" : "were"} your 4th trade of the day or later.` : "You never took more than 3 trades a day."}`,
    raise: rev
      ? "After a loss, wait 15 minutes before the next trade."
      : late
        ? "Stop at 3 trades a day."
        : null,
  };

  const risks = trades
    .filter(hasStop)
    .map((t) => riskUsd(t))
    .filter((r) => r > 0);
  const consistency: TraitWhy =
    risks.length < 3
      ? {
          why: "Too few trades with a stop to tell, so it sits at 50 for now.",
          raise: "Put a stop on your trades so Jaguar can see what you risk.",
        }
      : {
          why: `You risked between ${usd(Math.min(...risks))} and ${usd(Math.max(...risks))} a trade (about ${usd(avg(risks))} on average). The closer those are, the higher this goes.`,
          raise:
            Math.max(...risks) > avg(risks) * 1.3
              ? "Pick one amount to risk (say 1% of your account) and use the risk box on every order."
              : null,
        };
  return { patience, discipline, calm, consistency };
}

/**
 * A quiet word before an order that looks like your losing trades. Only when
 * your own record says that kind of trade loses. Advice, never a block.
 */
export function orderNote(
  trades: MirrorTrade[],
  next: { now: number; riskUsd: number },
): string | null {
  if (trades.length < 10) return null;
  const sorted = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const last = sorted[sorted.length - 1];
  const allWin = winRate(trades);
  // Right after a loss.
  if (last.pnl <= 0 && next.now - last.closedAt <= 15 * 60_000) {
    const rev = revengeTrades(trades);
    const revT = trades.filter((t) => rev.has(t.id));
    if (revT.length >= MIN && winRate(revT) < allWin)
      return `You closed a loss ${Math.max(1, Math.round((next.now - last.closedAt) / 60_000))} min ago. Your trades right after a loss win ${pct(winRate(revT))} of the time; your usual is ${pct(allWin)}. Still go?`;
  }
  // The 4th trade of the day or later.
  const today = dayKey(next.now);
  const todayCount = trades.filter((t) => dayKey(t.openedAt) === today).length;
  if (todayCount >= 3) {
    const nth = nthOfDay(trades);
    const late = trades.filter((t) => (nth.get(t.id) ?? 0) >= 4);
    if (late.length >= MIN && winRate(late) < allWin)
      return `This would be trade number ${todayCount + 1} today. Your 4th trades and later win ${pct(winRate(late))} of the time; your usual is ${pct(allWin)}.`;
  }
  // Bigger than usual.
  const risks = trades
    .filter(hasStop)
    .map((t) => riskUsd(t))
    .filter((r) => r > 0);
  if (risks.length >= MIN && next.riskUsd > 0) {
    const usual = avg(risks);
    const bigT = trades.filter((t) => hasStop(t) && riskUsd(t) > usual * 1.5);
    if (next.riskUsd > usual * 1.5 && bigT.length >= 3 && net(bigT) < 0)
      return `This risks ${usd(next.riskUsd)}, more than your usual ${usd(usual)}. Your bigger trades have lost ${usd(net(bigT))} together.`;
  }
  return null;
}
