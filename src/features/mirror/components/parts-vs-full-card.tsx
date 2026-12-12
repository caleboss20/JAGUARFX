"use client";
/**
 * Mirror: "Parts or the full target?" Your trades closed in parts, against
 * holding all of each one to the target you first set (parts-vs-full.ts).
 * Settles the doubt "I banked a part, then price hit my real target" with
 * your own record instead of a feeling. Advice, never a rule.
 */
import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MirrorTrade } from "../mirror";
import {
  closedInParts,
  partsVsFullTotals,
  riskOf,
  VERDICT_MIN_TRADES,
  type PartsVsFull,
  type PartsVsFullTotals,
} from "../parts-vs-full";
import { partsVsFullMany } from "../parts-vs-full-client";

/** The most recent trades in parts that are checked (one price request each). */
const MAX_CHECKED = 40;

const signed = (v: number) => `${v >= 0 ? "+" : "−"}${formatMoney(Math.abs(v))}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function verdictText(t: PartsVsFullTotals): string {
  const gap = formatMoney(Math.abs(t.ifHeld - t.withParts));
  switch (t.verdict) {
    case "early":
      return `Too early to tell: ${t.decided} of ${VERDICT_MIN_TRADES} trades decided. A few trades are luck; by ${VERDICT_MIN_TRADES} the answer starts to mean something.`;
    case "held":
      return `On your trades so far, holding everything to your target would have made ${gap} more. Your targets get reached: a smaller first part, or none, may suit you.`;
    case "parts":
      return `Taking parts made you ${gap} more than holding everything. Price often turns back before your target: parts suit the way you trade.`;
    case "same":
      return "About the same either way. Choose the one that keeps you calm and lets you follow your plan.";
  }
}

export function PartsVsFullCard({ trades, now }: { trades: MirrorTrade[]; now: number }) {
  const inParts = useMemo(
    () =>
      trades
        .filter(closedInParts)
        .sort((a, b) => b.closedAt - a.closedAt)
        .slice(0, MAX_CHECKED),
    [trades],
  );
  const key = inParts.map((t) => t.id).join(",");
  const [check, setCheck] = useState<{ key: string; results: PartsVsFull[]; failed: number }>();

  useEffect(() => {
    if (!inParts.length) return;
    const ctl = new AbortController();
    void partsVsFullMany(inParts, now, ctl.signal).then(({ results, failed }) => {
      if (!ctl.signal.aborted) setCheck({ key, results, failed });
    });
    return () => ctl.abort();
    // `key` stands for `inParts`; `now` ticks every minute and must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!inParts.length) return null;
  const done = check?.key === key ? check : undefined;
  const totals = done ? partsVsFullTotals(done.results, riskOf(inParts, done.results)) : null;

  return (
    <section
      className="border-border bg-surface mt-4 rounded-xl border p-5"
      aria-labelledby="parts-vs-full"
    >
      <h2 id="parts-vs-full" className="text-[17px] font-semibold tracking-tight">
        Parts or the full target?
      </h2>
      <p className="text-muted mt-0.5 max-w-3xl text-[12.5px] leading-relaxed">
        Your trades closed in parts, next to what each one would have made if you had held all of it
        to the target you first set, with your first stop. Your own record answers the doubt, not a
        feeling.
      </p>

      {!totals ? (
        <p className="text-muted mt-4 text-[13px]">
          Checking the prices for {plural(inParts.length, "trade")}...
        </p>
      ) : totals.decided === 0 ? (
        <p className="text-muted mt-4 text-[13px] leading-relaxed">
          {done && done.failed === inParts.length
            ? "Couldn't load the prices just now. Try again later."
            : "On these trades the price hasn't reached your target or your first stop yet. Too early to say."}
        </p>
      ) : (
        <>
          <div className="mt-4 grid max-w-xl grid-cols-2 gap-2">
            <Figure label="With parts (what you made)" value={totals.withParts} />
            <Figure label="Holding everything to the target" value={totals.ifHeld} />
          </div>
          <p className="text-muted mt-3 text-[12.5px] leading-relaxed">
            After a part closed, price went on to your full target on{" "}
            {plural(totals.reachedTarget, "trade")}, and back to your first stop on{" "}
            {plural(totals.reachedStop, "trade")} (there, the part you banked protected you).
          </p>
          <p className="mt-2 max-w-3xl text-[13px] leading-relaxed">{verdictText(totals)}</p>
          <p className="text-muted mt-2 text-[11.5px]">
            Advice from your own trades, not a rule. Fees are counted the same on both sides.
            {totals.open > 0 &&
              ` ${plural(totals.open, "trade")} where price reached neither yet ${totals.open === 1 ? "is" : "are"} left out.`}
          </p>
        </>
      )}
    </section>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-foreground/[0.04] rounded-lg p-3">
      <p className="text-muted text-[11.5px]">{label}</p>
      <p
        className={cn(
          "tabular mt-0.5 text-[18px] font-semibold",
          value > 0 ? "text-profit" : value < 0 ? "text-loss" : "",
        )}
      >
        {signed(value)}
      </p>
    </div>
  );
}
