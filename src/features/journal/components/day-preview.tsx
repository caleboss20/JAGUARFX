"use client";
/**
 * Day preview: click a day on the journal calendar and this panel slides in
 * with everything that happened that day:
 *
 *   - the day's result, trades, wins / losses
 *   - a 24-hour timeline showing when each trade was open
 *   - your notes for that day (added from Notes with "Add to journal")
 *   - every trade in order, each with its chart (captured at entry, press play
 *     to relive it), its numbers and what you wrote in your review
 *
 * Close with ×, Esc, or a click outside.
 */
import { useScope } from "@/features/real/scope";
import { ArrowDown, ArrowUp, ChevronRight, NotebookPen, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { CoinBadge } from "@/features/market/components/coin-badge";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import {
  tradeDrawings,
  EMPTY_REVIEW,
  reviewProgress,
  useCapture,
  useReviews,
  type Review,
} from "../journal-store";
import { formatIn, newestFirst, valueIn, type Unit } from "../journal-stats";
import { formatDuration, resultR, sessionAt } from "../trade-story";
import { TradeReplayChart } from "./trade-replay-chart";
import type { Note } from "@/features/notes/notes-store";
import { htmlToText, noteName } from "@/features/notes/note-format";

const marketName = (symbol: string) => marketInfo(symbol)?.displayName ?? symbol;
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const tone = (v: number) => (v > 0 ? "text-profit" : v < 0 ? "text-loss" : "text-muted");

export function DayPreview({
  day,
  trades,
  unit,
  startingBalance,
  notes,
  onClose,
}: {
  /** Notes you added to this day. */
  notes: Note[];
  /** "2026-12-01" */
  day: string;
  /** The trades that closed that day. */
  trades: ClosedTrade[];
  unit: Unit;
  startingBalance: number;
  onClose: () => void;
}) {
  const reviews = useReviews();
  const ordered = [...trades].sort((a, b) => a.openedAt - b.openedAt);
  const total = ordered.reduce((sum, t) => sum + valueIn(t, unit, startingBalance), 0);
  const wins = ordered.filter((t) => t.pnl > 0).length;
  const date = new Date(`${day}T12:00`);

  // Esc closes the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close day preview"
        onClick={onClose}
        className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-label={`Trades on ${date.toDateString()}`}
        className="bg-background border-border relative flex h-full w-full max-w-[620px] flex-col border-l shadow-2xl"
      >
        {/* Day header */}
        <header className="border-border flex items-start gap-3 border-b px-5 py-4">
          <div>
            <p className="text-muted text-[11px] font-medium">Day replay</p>
            <h2 className="text-[17px] font-semibold">
              {date.toLocaleDateString(undefined, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </h2>
            <p className="text-muted mt-0.5 text-[12px]">
              {ordered.length} trade{ordered.length !== 1 ? "s" : ""} · {wins} won ·{" "}
              {ordered.length - wins} lost
            </p>
          </div>
          <p className={cn("tabular ml-auto text-[22px] font-semibold", tone(total))}>
            {formatIn(total, unit)}
          </p>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="text-muted hover:text-foreground hover:bg-foreground/[0.06] -mr-1 grid size-8 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {notes.length > 0 && <DayNotes notes={notes} />}
          {ordered.length > 0 ? (
            <DayTimeline day={day} trades={ordered} />
          ) : (
            <p className="text-muted mt-4 text-[12.5px]">No trades closed this day.</p>
          )}
          {/* Newest on top (last in, first out); each keeps its number in the day. */}
          <ol className="mt-5 space-y-4">
            {newestFirst(ordered).map((t) => (
              <TradeCard
                key={t.id}
                index={ordered.indexOf(t) + 1}
                trade={t}
                review={reviews[t.id] ?? EMPTY_REVIEW}
                value={valueIn(t, unit, startingBalance)}
                unit={unit}
              />
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}

/** A 24-hour strip: one bar per trade, from when it opened to when it closed. */
function DayTimeline({ day, trades }: { day: string; trades: ClosedTrade[] }) {
  const start = new Date(`${day}T00:00`).getTime();
  const span = 24 * 3_600_000;
  const pct = (ms: number) => Math.min(100, Math.max(0, ((ms - start) / span) * 100));
  return (
    <div>
      <p className="text-muted text-[11px] font-medium">When you traded</p>
      <div className="bg-foreground/[0.04] relative mt-2 h-8 rounded-md">
        {[6, 12, 18].map((h) => (
          <span
            key={h}
            className="bg-foreground/10 absolute inset-y-0 w-px"
            style={{ left: `${(h / 24) * 100}%` }}
          />
        ))}
        {trades.map((t, i) => (
          <span
            key={t.id}
            title={`Trade ${i + 1}: ${clock(t.openedAt)} – ${clock(t.closedAt)}`}
            className={cn(
              "absolute top-1.5 grid h-5 min-w-5 place-items-center rounded text-[10px] font-bold text-white",
              t.pnl > 0 ? "bg-profit" : "bg-loss",
            )}
            style={{
              left: `${pct(t.openedAt)}%`,
              width: `${Math.max(0, pct(t.closedAt) - pct(t.openedAt))}%`,
            }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <div className="text-muted mt-1 flex justify-between text-[10px]">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>24:00</span>
      </div>
    </div>
  );
}

function TradeCard({
  index,
  trade: t,
  review,
  value,
  unit,
}: {
  index: number;
  trade: ClosedTrade;
  review: Review;
  value: number;
  unit: Unit;
}) {
  const journalBase = useScope().journal;
  const capture = useCapture(t.id);
  const buy = t.side === "buy";
  const r = resultR(t);
  const { done, total } = reviewProgress(review);
  const tags = [
    review.setup && `Setup ${review.setup}`,
    review.execution && `${review.execution} execution`,
    review.followedPlan !== undefined && (review.followedPlan ? "Followed plan" : "Broke plan"),
    review.feelingIn && `In: ${review.feelingIn}`,
    review.feelingOut && `Out: ${review.feelingOut}`,
    ...review.reasons,
  ].filter(Boolean) as string[];
  const mistakes = review.mistakes.filter((m) => m !== "None");

  return (
    <li className="border-border bg-surface rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="bg-foreground/[0.06] grid size-6 place-items-center rounded-full text-[11px] font-bold">
          {index}
        </span>
        <CoinBadge symbol={t.symbol} className="size-5 text-[8px]" />
        <span className="text-[13px] font-semibold">{marketName(t.symbol)}</span>
        <span
          className={cn(
            "flex items-center gap-0.5 text-[12px] font-semibold",
            buy ? "text-profit" : "text-loss",
          )}
        >
          {buy ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
          {buy ? "Buy" : "Sell"}
        </span>
        <span className="text-muted text-[12px]">
          {clock(t.openedAt)} – {clock(t.closedAt)} · {formatDuration(t.closedAt - t.openedAt)} ·{" "}
          {sessionAt(t.openedAt)}
        </span>
        <span className={cn("tabular ml-auto text-[14px] font-semibold", tone(value))}>
          {formatIn(value, unit)}
          {unit !== "R" && (
            <span className="text-muted ml-1.5 text-[11px] font-medium">
              {r >= 0 ? "+" : ""}
              {r.toFixed(2)}R
            </span>
          )}
        </span>
      </div>

      <div className="mt-3">
        <TradeReplayChart trade={t} drawings={tradeDrawings(capture)} view="entry" compact />
      </div>

      {/* What you wrote about it */}
      {done > 0 ? (
        <div className="mt-3 space-y-2">
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="bg-foreground/[0.05] rounded-full px-2 py-0.5 text-[11px] font-medium"
                >
                  {tag}
                </span>
              ))}
              {mistakes.map((m) => (
                <span
                  key={m}
                  className="bg-loss/10 text-loss rounded-full px-2 py-0.5 text-[11px] font-medium"
                >
                  {m}
                </span>
              ))}
            </div>
          )}
          {review.note && (
            <p className="bg-foreground/[0.04] rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
              {review.note}
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted mt-3 text-[12px]">You haven&apos;t reviewed this trade yet.</p>
      )}

      <Link
        href={`${journalBase}/${t.id}`}
        className="text-brand-ink mt-3 inline-flex items-center gap-0.5 text-[12px] font-semibold hover:underline"
      >
        {done < total ? "Review this trade" : "Open full review"}
        <ChevronRight className="size-3.5" />
      </Link>
    </li>
  );
}

/** The notes you added to this day, each opening in Notes. */
function DayNotes({ notes }: { notes: Note[] }) {
  return (
    <section className="mb-5">
      <p className="text-muted mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] uppercase">
        <NotebookPen className="size-3.5" /> Your notes
      </p>
      <ul className="space-y-1.5">
        {notes.map((n) => {
          const text = htmlToText(n.body).replace(/\s+/g, " ").trim();
          return (
            <li key={n.id}>
              <Link
                href={`/notes?note=${n.id}`}
                className="border-border bg-surface hover:border-foreground/25 block rounded-lg border px-3 py-2"
              >
                <span className="flex items-center gap-1 text-[13px] font-semibold">
                  {noteName(n)}
                  <ChevronRight className="text-muted ml-auto size-4" />
                </span>
                {text && (
                  <span className="text-muted line-clamp-2 text-[12px] leading-snug">{text}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
