"use client";
/**
 * One trade in the journal (/journal/[id]):
 *
 *   ┌ header: BTC/USD · ↑ Buy · Wed, Dec 2 · ‹ Previous | Next ›
 *   ├ left:  the numbers (result, R, prices, timing, costs)
 *   └ right: the trade on the chart (captured at entry, replayable),
 *            "How the trade played out" (Jaguar's read), and your review.
 *
 * Everything is filled in automatically except the review. It saves as you
 * go (nothing is lost if you leave), and a Save button confirms it and takes
 * you to the next trade still waiting for a review.
 */
import { orderText } from "@/features/trade/entry-text";
import { useScope } from "@/features/real/scope";
import { VoiceButton } from "@/components/ui/voice-button";
import { lotsText } from "@/features/trade/order-math";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Info,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isForex, marketInfo } from "@/features/market/symbols";
import { usePlans } from "@/features/plan/plan-store";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { usePaperAccount, type ClosedTrade } from "@/features/trade/paper-engine";
import {
  EMPTY_REVIEW,
  reflectionQuestions,
  FEELINGS,
  reviewProgress,
  tradeDrawings,
  updateReview,
  useCapture,
  useReviews,
  type Execution,
  type Review,
  type SetupGrade,
} from "../journal-store";
import {
  excursions,
  formatDuration,
  partsRNote,
  plannedRR,
  resultR,
  sessionAt,
  tradeStory,
  type Candle,
} from "../trade-story";
import { Term } from "./journal-help";
import { PartsBreakdown } from "@/features/trade/components/parts-breakdown";
import { timeframesFor, type ViewId } from "../replay-timeframes";
import { TradeReplayChart, VIEWS } from "./trade-replay-chart";
import { RememberTradeButton } from "@/features/hunt/components/remember-trade-button";

const REASONS = [
  "Trend",
  "Support / resistance",
  "Break of structure",
  "Liquidity grab",
  "Supply / demand zone",
  "Fibonacci level",
  "Candle pattern",
  "News",
];
const MISTAKES = [
  "None",
  "Entered too early",
  "Entered too late",
  "No clear setup",
  "Moved my stop",
  "Closed too early",
  "Risked too much",
  "Revenge trade",
  "Chased the price (FOMO)",
];

const marketName = (symbol: string) => marketInfo(symbol)?.displayName ?? symbol;
const dateLabel = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const timeLabel = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

export function TradeReview({ id }: { id: string }) {
  const journalBase = useScope().journal;
  const account = usePaperAccount();
  const trades = account.closed; // newest first
  const index = trades.findIndex((t) => t.id === id);
  const trade = trades[index];
  const reviews = useReviews();
  // The next trade (newest first) that still has unanswered questions.
  const nextToReview = trades.find((t) => {
    if (t.id === id) return false;
    const { done, total } = reviewProgress(reviews[t.id] ?? EMPTY_REVIEW);
    return done < total;
  })?.id;

  if (!trade) {
    return (
      <div className="text-muted mx-auto max-w-md py-24 text-center text-sm">
        <p>This trade isn&apos;t in the current paper account.</p>
        <Link
          href={journalBase}
          className="text-brand-ink mt-3 inline-flex items-center gap-1.5 font-semibold"
        >
          <ArrowLeft className="size-4" /> Back to the journal
        </Link>
      </div>
    );
  }
  // Remount per trade, so the chart and the read start fresh.
  return (
    <TradeReviewBody
      key={trade.id}
      trade={trade}
      newer={trades[index - 1]?.id}
      older={trades[index + 1]?.id}
      nextToReview={nextToReview}
    />
  );
}

function TradeReviewBody({
  trade,
  newer,
  older,
  nextToReview,
}: {
  trade: ClosedTrade;
  newer?: string;
  older?: string;
  nextToReview?: string;
}) {
  const capture = useCapture(trade.id);
  const review = useReviews()[trade.id] ?? EMPTY_REVIEW;
  const [view, setView] = useState<ViewId>("entry");
  const [story, setStory] = useState<{ candles: Candle[]; barMs: number } | null>(null);
  const buy = trade.side === "buy";
  const r = resultR(trade);
  const rr = plannedRR(trade);
  const rNote = partsRNote(trade);
  const ex = story ? excursions(trade, story.candles, story.barMs) : null;

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-6">
      {/* ---- Header ---- */}
      <Link
        href="/journal"
        className="text-muted hover:text-foreground inline-flex items-center gap-1 text-[12px]"
      >
        <ArrowLeft className="size-3.5" /> Journal
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="flex items-center gap-2.5 text-[22px] font-semibold tracking-tight">
          <CoinBadge symbol={trade.symbol} className="size-7 text-[10px]" />
          {marketName(trade.symbol)}
          <span className="text-muted">·</span>
          <span className={cn("flex items-center gap-1", buy ? "text-profit" : "text-loss")}>
            {buy ? <ArrowUp className="size-5" /> : <ArrowDown className="size-5" />}
            {orderText(trade.side, trade.entryType)}
          </span>
          <span className="text-muted">·</span>
          <span className="text-muted font-medium">{dateLabel(trade.openedAt)}</span>
        </h1>
        <span className="bg-brand/15 text-brand-ink rounded-full px-2 py-0.5 text-[11px] font-semibold">
          {trade.imported ? `Imported from ${trade.imported.from}` : "Journaled automatically"}
        </span>
        <div className="ml-auto flex">
          <NavLink id={newer} label="Newer trade" icon="left" />
          <NavLink id={older} label="Older trade" icon="right" />
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* ---- The numbers ---- */}
        {/* Sticky on wide screens: the numbers stay in view while you scroll the review. */}
        <section className="border-border bg-surface rounded-xl border p-5 lg:sticky lg:top-6 lg:self-start">
          <h2 className="text-[13px] font-semibold">The numbers</h2>
          <p
            className={cn(
              "tabular mt-3 text-[32px] font-semibold tracking-tight",
              trade.pnl >= 0 ? "text-profit" : "text-loss",
            )}
          >
            {trade.pnl >= 0 ? "+" : "−"}
            {formatMoney(Math.abs(trade.pnl))}
          </p>
          <p className="text-muted text-[11px]">Result after costs</p>

          <Group title="Result">
            <Row
              label={
                <>
                  In R (vs what you risked)
                  <Term k="R" />
                </>
              }
            >
              <span className={r >= 0 ? "text-profit" : "text-loss"}>
                {r >= 0 ? "+" : ""}
                {r.toFixed(2)}R
              </span>
            </Row>
            <Row
              label={
                <>
                  Planned reward : risk
                  <Term k="rewardRisk" />
                </>
              }
            >
              {rr ? `1 : ${rr.toFixed(2)}` : "No target"}
            </Row>
            {rNote && <p className="text-muted -mt-0.5 mb-1 text-[11px] leading-snug">{rNote}</p>}
            <Row label="How it ended">
              {trade.reason === "take-profit"
                ? "Target hit"
                : trade.reason === "stop-loss"
                  ? "Stop hit"
                  : trade.reason === "stop-out"
                    ? "Stop out (margin level below 50%)"
                    : trade.reason === "rule-break"
                      ? "Closed by the firm (challenge rule broken)"
                      : "Closed by hand"}
            </Row>
          </Group>
          <Group title="Prices">
            <Row
              label={
                (trade.parts ?? []).some((p) => p.done) ? "Entry to average exit" : "Entry to exit"
              }
            >
              <span className="inline-flex items-center gap-1.5">
                {formatQuote(trade.entry)} <ArrowRight className="text-muted size-3.5" />{" "}
                {formatQuote(trade.exit)}
              </span>
            </Row>
            <Row label="Stop loss">{formatQuote(trade.initialStopLoss ?? trade.stopLoss)}</Row>
            <Row label="Take profit">
              {trade.takeProfit !== undefined ? formatQuote(trade.takeProfit) : "Not set"}
            </Row>
            <Row label="Size">
              {/* Forex counts in lots (1 lot = 100,000 units), crypto in coins */}
              {isForex(trade.symbol)
                ? lotsText(trade.size, marketInfo(trade.symbol)?.lotUnits ?? 1)
                : trade.size}
            </Row>
          </Group>
          <Group title="Timing">
            <Row label="Opened">{timeLabel(trade.openedAt)}</Row>
            <Row label="Trade took">{formatDuration(trade.closedAt - trade.openedAt)}</Row>
            <Row
              label={
                <>
                  Session
                  <Term k="session" />
                </>
              }
            >
              {sessionAt(trade.openedAt)}
            </Row>
          </Group>
          <Group title="Costs">
            <Row label="Fees">{formatMoney(trade.fees)}</Row>
            <Row label="Overnight swap">{formatMoney(trade.swap ?? 0)}</Row>
          </Group>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          {/* ---- The trade on the chart ---- */}
          <section className="border-border bg-surface rounded-xl border p-5">
            <div className="flex flex-wrap items-center gap-2">
              <div>
                <h2 className="text-[13px] font-semibold">The trade on the chart</h2>
                <p className="text-muted text-[11px]">
                  Captured automatically when you entered
                  {capture?.drawings.length
                    ? `, with your ${capture.drawings.length} drawing${capture.drawings.length > 1 ? "s" : ""}`
                    : ""}
                  {capture?.duringTrade?.length
                    ? ` (+${capture.duringTrade.length} drawn while the trade was open)`
                    : ""}
                  . Press play to relive it.
                </p>
              </div>
              <RememberTradeButton
                trade={{
                  symbol: trade.symbol,
                  side: trade.side,
                  openedAt: trade.openedAt,
                  interval: timeframesFor(trade.closedAt - trade.openedAt).setup.api,
                  drawings: tradeDrawings(capture),
                }}
              />
              <div role="tablist" className="bg-foreground/5 flex rounded-lg p-0.5">
                {VIEWS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={view === v.id}
                    title={v.hint}
                    onClick={() => setView(v.id)}
                    className={cn(
                      "h-7 rounded-md px-3 text-[12px] font-medium transition-colors",
                      view === v.id ? "bg-surface shadow-sm" : "text-muted hover:text-foreground",
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3">
              <TradeReplayChart
                trade={trade}
                drawings={tradeDrawings(capture)}
                view={view}
                onCandles={
                  view === "entry" ? (candles, barMs) => setStory({ candles, barMs }) : undefined
                }
              />
            </div>
          </section>

          {/* ---- A trade closed in parts: each part, then the rest ---- */}
          <PartsBreakdown trade={trade} />

          {/* ---- Jaguar's read ---- */}
          <section className="border-border bg-surface rounded-xl border p-5">
            <h2 className="text-[13px] font-semibold">How the trade played out</h2>
            <p className="text-muted text-[11px]">
              Jaguar read the candles from your entry to your exit.
            </p>
            {ex ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <Stat
                    label={
                      <>
                        Best it got
                        <Term k="bestItGot" />
                      </>
                    }
                    value={`+${ex.bestR.toFixed(2)}R`}
                    tone="profit"
                  />
                  <Stat
                    label={
                      <>
                        Worst it got
                        <Term k="worstItGot" />
                      </>
                    }
                    value={`${ex.worstR.toFixed(2)}R`}
                    tone="loss"
                  />
                  <Stat
                    label="You kept"
                    value={`${r >= 0 ? "+" : ""}${r.toFixed(2)}R`}
                    tone={r >= 0 ? "profit" : "loss"}
                  />
                </div>
                <ul className="mt-3 space-y-2">
                  {tradeStory(trade, ex).map((i) => {
                    const Icon =
                      i.tone === "good" ? CircleCheck : i.tone === "warn" ? CircleAlert : Info;
                    return (
                      <li
                        key={i.text}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-[13px] leading-relaxed",
                          i.tone === "good" && "bg-profit/[0.07]",
                          i.tone === "warn" && "bg-brand/[0.08]",
                          i.tone === "info" && "bg-foreground/[0.04]",
                        )}
                      >
                        <Icon
                          className={cn(
                            "mt-[3px] size-4 shrink-0",
                            i.tone === "good" && "text-profit",
                            i.tone === "warn" && "text-brand-ink",
                            i.tone === "info" && "text-muted",
                          )}
                          aria-hidden
                        />
                        <span>{i.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="text-muted mt-3 text-[12px]">Reading the candles…</p>
            )}
          </section>

          <ReviewForm
            tradeId={trade.id}
            review={review}
            nextToReview={nextToReview}
            wrongIf={trade.wrongIf}
            pnl={trade.pnl}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Your review (autosaves)
// ---------------------------------------------------------------------------

function ReviewForm({
  tradeId,
  review,
  nextToReview,
  wrongIf,
  pnl,
}: {
  tradeId: string;
  review: Review;
  nextToReview?: string;
  pnl: number;
  /** What you wrote before entering: "I'm wrong if...". */
  wrongIf?: string;
}) {
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const journalBase = useScope().journal;
  const router = useRouter();
  // "Saved" flashes after every change, so you can see nothing is lost.
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 1500);
    return () => clearTimeout(t);
  }, [justSaved]);
  const save = (patch: Partial<Review>) => {
    updateReview(tradeId, patch);
    setJustSaved(true);
  };
  const finish = () => router.push(nextToReview ? `${journalBase}/${nextToReview}` : journalBase);
  const toggle = (list: string[], item: string) => {
    if (item === "None") return list.includes("None") ? [] : ["None"];
    const next = list.filter((x) => x !== "None");
    return next.includes(item) ? next.filter((x) => x !== item) : [...next, item];
  };
  const { done, total } = reviewProgress(review);

  return (
    <section className="border-border bg-surface rounded-xl border p-5">
      <div className="flex items-center gap-3">
        <div>
          <h2 className="text-[13px] font-semibold">Your review</h2>
          <p className="text-muted text-[11px]">Saved as you go. Honest answers, better trader.</p>
        </div>
        <div className="ml-auto flex items-center gap-2 text-[11px]">
          <span className="text-muted">
            {done} of {total} answered
          </span>
          <span className="bg-foreground/10 h-1.5 w-24 overflow-hidden rounded-full">
            <span
              className="bg-brand block h-full rounded-full transition-[width]"
              style={{ width: `${(done / total) * 100}%` }}
            />
          </span>
          {done === total && <Check className="text-profit size-4" aria-label="Review complete" />}
        </div>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-2">
        {wrongIf && (
          <div className="border-border rounded-lg border px-3 py-2.5 md:col-span-2">
            <p className="text-muted text-[12px]">
              Before entering you wrote: I&apos;m wrong if...
            </p>
            <p className="mt-0.5 text-[13.5px] font-medium">{wrongIf}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-[12.5px]">Did it happen?</span>
              <Chips
                options={["Yes, it happened", "No"]}
                selected={
                  review.wrongIfHappened === undefined
                    ? []
                    : [review.wrongIfHappened ? "Yes, it happened" : "No"]
                }
                onPick={(v) => save({ wrongIfHappened: v !== "No" })}
              />
            </div>
            {review.wrongIfHappened === true && (
              <p className="text-muted mt-1.5 text-[12px]">
                Then the trade told you it was wrong. Next time, closing right there keeps the loss
                small.
              </p>
            )}
          </div>
        )}
        <Field label="Which plan were you following?" hint="From your plans in Strategy">
          <PlanPicker value={review.planId} onChange={(planId) => save({ planId })} />
        </Field>
        <Field label="Did you follow your plan?">
          <Chips
            options={["Yes", "No"]}
            selected={review.followedPlan === undefined ? [] : [review.followedPlan ? "Yes" : "No"]}
            onPick={(v) => save({ followedPlan: v === "Yes" })}
          />
        </Field>
        <Field label="How good was the setup?" hint="A+ = textbook, C = weak">
          <Chips
            options={["A+", "A", "B", "C"]}
            selected={review.setup ? [review.setup] : []}
            onPick={(v) => save({ setup: v as SetupGrade })}
          />
        </Field>
        <Field label="How well did you carry it out?">
          <Chips
            options={["Great", "Good", "Okay", "Poor"]}
            selected={review.execution ? [review.execution] : []}
            onPick={(v) => save({ execution: v as Execution })}
          />
        </Field>
        <Field label="How did you feel going in?">
          <Chips
            options={FEELINGS}
            selected={review.feelingIn ? [review.feelingIn] : []}
            onPick={(v) => save({ feelingIn: v })}
          />
        </Field>
        <Field label="Why did you take it?" hint="Pick all that apply">
          <Chips
            options={REASONS}
            selected={review.reasons}
            onPick={(v) => save({ reasons: toggle(review.reasons, v) })}
          />
        </Field>
        <Field label="Any mistakes?" hint="Pick all that apply">
          <Chips
            options={MISTAKES}
            selected={review.mistakes}
            onPick={(v) => save({ mistakes: toggle(review.mistakes, v) })}
          />
        </Field>
        <Field label="How did you feel getting out?">
          <Chips
            options={FEELINGS}
            selected={review.feelingOut ? [review.feelingOut] : []}
            onPick={(v) => save({ feelingOut: v })}
          />
        </Field>
        <Field label="How did you manage it?">
          <input
            defaultValue={review.management}
            onChange={(e) => save({ management: e.target.value })}
            placeholder="e.g. Took half at 1R, moved my stop to entry"
            className="border-border bg-surface focus:border-foreground/40 h-9 w-full rounded-md border px-3 text-[13px] outline-none"
          />
        </Field>
      </div>
      <div className="border-border mt-5 rounded-lg border p-4">
        <p className="text-[13px] font-semibold">Think it through</p>
        <p className="text-muted text-[11.5px]">Optional. A few honest words are enough.</p>
        <div className="mt-3 space-y-3">
          {reflectionQuestions(pnl, review.mistakes).map((q) => (
            <label key={q} className="block">
              <span className="text-[12.5px]">{q}</span>
              <textarea
                rows={2}
                defaultValue={review.reflections?.[q] ?? ""}
                onBlur={(e) => {
                  if ((review.reflections?.[q] ?? "") === e.target.value) return;
                  save({ reflections: { ...review.reflections, [q]: e.target.value } });
                }}
                className="border-border bg-surface focus:border-brand mt-1 w-full resize-y rounded-md border px-2.5 py-1.5 text-[13px] outline-none"
              />
            </label>
          ))}
        </div>
      </div>

      <Field label="Notes" className="mt-5">
        <VoiceButton
          className="mb-1.5"
          onText={(t) => {
            const el = noteRef.current;
            if (!el) return;
            el.value = el.value ? `${el.value.trimEnd()} ${t}` : t;
            save({ note: el.value });
          }}
        />
        <textarea
          ref={noteRef}
          defaultValue={review.note}
          onChange={(e) => save({ note: e.target.value })}
          rows={4}
          placeholder="What went well? What will you do differently next time?"
          className="border-border bg-surface focus:border-foreground/40 w-full rounded-md border px-3 py-2 text-[13px] leading-relaxed outline-none"
        />
      </Field>

      <div className="border-border mt-5 flex flex-wrap items-center gap-3 border-t pt-4">
        <p
          aria-live="polite"
          className={cn(
            "flex items-center gap-1.5 text-[12px] transition-colors",
            justSaved ? "text-profit font-semibold" : "text-muted",
          )}
        >
          <Check className="size-3.5" />
          {justSaved ? "Saved" : "Your answers are saved automatically"}
        </p>
        <button
          type="button"
          onClick={finish}
          className="bg-brand text-brand-foreground ml-auto inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-semibold hover:opacity-90"
        >
          <Check className="size-4" />
          {nextToReview ? "Save & review next trade" : "Save & back to journal"}
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

function NavLink({ id, label, icon }: { id?: string; label: string; icon: "left" | "right" }) {
  const journalBase = useScope().journal;
  const cls =
    "border-border flex h-8 items-center gap-1 border px-3 text-[12px] first:rounded-l-md last:rounded-r-md";
  const content = (
    <>
      {icon === "left" && <ChevronLeft className="size-3.5" />}
      {label}
      {icon === "right" && <ChevronRight className="size-3.5" />}
    </>
  );
  return id ? (
    <Link href={`${journalBase}/${id}`} className={cn(cls, "hover:bg-foreground/5")}>
      {content}
    </Link>
  ) : (
    <span className={cn(cls, "text-muted opacity-50")} aria-disabled>
      {content}
    </span>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-border mt-4 border-t pt-3">
      <p className="text-muted text-[10.5px] font-semibold tracking-[0.1em] uppercase">{title}</p>
      <dl className="mt-1.5 space-y-1.5">{children}</dl>
    </div>
  );
}

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
      <dt className="text-muted flex items-center">{label}</dt>
      <dd className="tabular text-right font-medium">{children}</dd>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: React.ReactNode;
  value: string;
  tone: "profit" | "loss";
}) {
  return (
    <div className="bg-foreground/[0.03] rounded-lg px-3 py-2">
      <p className="text-muted flex items-center text-[11px]">{label}</p>
      <p
        className={cn(
          "tabular text-[16px] font-semibold",
          tone === "profit" ? "text-profit" : "text-loss",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <p className="text-[12px] font-medium">
        {label}
        {hint && <span className="text-muted ml-1.5 font-normal">{hint}</span>}
      </p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Chips({
  options,
  selected,
  onPick,
}: {
  options: string[];
  selected: string[];
  onPick: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(o)}
            className={cn(
              "h-7 rounded-full border px-3 text-[12px] transition-colors",
              on
                ? "border-brand bg-brand/15 text-brand-ink font-medium"
                : "border-border text-muted hover:text-foreground hover:border-foreground/30",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** Pick the plan this trade was meant to follow (or "No plan"). */
function PlanPicker({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (planId: string) => void;
}) {
  const { plans } = usePlans();
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      className="border-border bg-surface h-9 w-full rounded-md border px-2.5 text-[13px]"
    >
      <option value="" disabled>
        Choose a plan…
      </option>
      {plans.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name || "Untitled plan"}
        </option>
      ))}
      <option value="none">No plan</option>
    </select>
  );
}
