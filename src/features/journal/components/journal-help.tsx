"use client";
/**
 * Plain-English help for the journal, so a beginner never meets a word they
 * don't understand:
 *
 *   <Term k="R" />          an (i) next to a label that opens a short explanation
 *   <RExplainer trade={…} /> a "What is R?" card worked out on YOUR last trade
 *
 * Every explanation lives in TERMS, one place to keep the wording consistent.
 */
import { GraduationCap, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { plannedRR, resultR, riskPerUnit } from "../trade-story";

export const TERMS = {
  R: {
    title: "R",
    body: "R is the amount you risked on a trade: what you'd lose if your stop loss is hit. Measuring results in R makes every trade comparable, big or small. +2R = you made twice what you risked. −1R = you lost exactly what you planned to. Example: you risk $10 and make $20, that's +2R.",
  },
  units: {
    title: "$, % and R",
    body: "Three ways to see the same results. $ is money. % is that money as a share of the balance you started with. R is the result compared with what you risked on each trade (the fairest way to judge your trading).",
  },
  rewardRisk: {
    title: "Reward : risk",
    body: "How much you aimed to make for each $1 you risked. 1 : 2 means: risk $1 to make $2. With 1 : 2 you can be wrong more than half the time and still make money.",
  },
  winRate: {
    title: "Win rate",
    body: "Out of all your trades, the share that made money. A high win rate isn't everything: you can win only 4 in 10 trades and still grow your account if your wins are bigger than your losses.",
  },
  averageTrade: {
    title: "Average trade",
    body: "What one trade earns you on average, in R (traders call this expectancy). Above 0 means your way of trading makes money over time: that's an edge. Example: +0.3R when you risk $10 is about $3 per trade.",
  },
  winVsLoss: {
    title: "Average win vs loss",
    body: "Your typical winning trade next to your typical losing one. You want the green bar longer than the red: it means your wins pay for your losses.",
  },
  distribution: {
    title: "Where your trades ended",
    body: "Each bar counts your trades by result. A tall bar at −1R is fine: your stop did its job. Bars further left mean you lost more than you planned (a moved stop, or no stop). Green bars on the right are wins of 1R or more.",
  },
  heatmap: {
    title: "Calendar colours",
    body: 'Green days made money, red days lost. Like GitHub\'s activity squares, the deeper the colour, the bigger the day: your biggest win of the month is the deepest green. "3W · 2L" means 3 trades won and 2 lost that day. The dots are those trades in the order they closed (green won, red lost), so you can spot a day like "lost, lost, then forced more trades". The last column adds up the week.',
  },
  bestItGot: {
    title: "Best it got",
    body: "How far price moved in your favour while the trade was open, in R. If this is much bigger than what you kept, you may be closing winners too early.",
  },
  worstItGot: {
    title: "Worst it got",
    body: "How far price moved against you while the trade was open, in R. −1R means it reached your stop.",
  },
  session: {
    title: "Session",
    body: "Which market was busiest when you entered: Asia, London or New York. Many traders find they do better in one session; your journal will show you which.",
  },
} as const;

/** An (i) next to a label that explains it in plain words. */
export function Term({ k, align }: { k: keyof typeof TERMS; align?: "left" | "right" }) {
  const t = TERMS[k];
  return (
    <InfoTip title={t.title} align={align} className="ml-1 align-middle">
      {t.body}
    </InfoTip>
  );
}

// ---------------------------------------------------------------------------
// "What is R?" card, remembered once dismissed (per browser)
// ---------------------------------------------------------------------------

const SEEN_KEY = "jaguar-journal-r-explained";
const listeners = new Set<() => void>();
function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* private mode: it just shows again next time */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Explains R with the trader's own most recent trade as the example. */
export function RExplainer({ trade }: { trade?: ClosedTrade }) {
  // Server render: treat as seen, so the card never flashes in then out.
  const seen = useSyncExternalStore(subscribe, readSeen, () => true);
  if (seen || !trade) return null;

  const risk = riskPerUnit(trade) * trade.size;
  const r = resultR(trade);
  const rr = plannedRR(trade);
  const won = trade.pnl >= 0;

  return (
    <section className="border-brand/30 bg-brand/[0.06] relative mt-4 rounded-xl border p-4">
      <button
        type="button"
        aria-label="Hide this explanation"
        onClick={markSeen}
        className="text-muted hover:text-foreground absolute top-3 right-3 grid size-7 place-items-center rounded-md"
      >
        <X className="size-4" />
      </button>
      <h2 className="flex items-center gap-2 text-[14px] font-semibold">
        <GraduationCap className="text-brand size-4" />
        New to &quot;R&quot;? Here it is with your last trade
      </h2>
      <div className="mt-3 grid gap-3 text-[13px] sm:grid-cols-3">
        <Step n={1} title="What you risked = 1R">
          From your entry to your stop loss, you stood to lose{" "}
          <b>{risk > 0 ? formatMoney(risk) : "an unknown amount (no stop)"}</b>. That amount is your{" "}
          <b>1R</b>.
        </Step>
        <Step n={2} title={won ? "What you made" : "What you lost"}>
          You {won ? "made" : "lost"} <b>{formatMoney(Math.abs(trade.pnl))}</b>.{" "}
          {risk > 0 && (
            <>
              {formatMoney(Math.abs(trade.pnl))} ÷ {formatMoney(risk)} ={" "}
              <b className={won ? "text-profit" : "text-loss"}>
                {r >= 0 ? "+" : "−"}
                {Math.abs(r).toFixed(2)}R
              </b>
              .
            </>
          )}
        </Step>
        <Step n={3} title="Why it matters">
          {rr
            ? `You aimed for ${rr.toFixed(1)}R (1 : ${rr.toFixed(1)}). `
            : "You didn't set a target. "}
          Keep losses at −1R and let wins reach 2R or more, and you can lose half your trades and
          still grow.
        </Step>
      </div>
      <button
        type="button"
        onClick={markSeen}
        className="bg-brand text-brand-foreground mt-3 h-8 rounded-md px-3 text-[12px] font-semibold"
      >
        Got it
      </button>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-surface rounded-lg p-3">
      <p className="flex items-center gap-2 text-[12px] font-semibold">
        <span className="bg-brand text-brand-foreground grid size-5 place-items-center rounded-full text-[11px]">
          {n}
        </span>
        {title}
      </p>
      <p className="text-muted mt-1.5 leading-relaxed">{children}</p>
    </div>
  );
}
