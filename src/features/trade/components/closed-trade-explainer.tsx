"use client";
/**
 * "What happened in this trade?" pop-up, opened from the info icon on a
 * closed trade. Step by step, in plain words, with the maths at the end.
 */
import { partsStory } from "../trade-parts";
import { PartsBreakdown } from "./parts-breakdown";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { ClosedTrade } from "../paper-engine";
import { explainTrade } from "../trade-explain";

export function ClosedTradeExplainer({
  trade,
  onClose,
}: {
  trade: ClosedTrade;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const e = explainTrade(trade);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onCancel={(ev) => {
        ev.preventDefault();
        onClose();
      }}
      onClick={(ev) => {
        ev.stopPropagation(); // the table row behind shows the trade on the chart
        if (ev.target === ref.current) onClose();
      }}
      aria-labelledby="explain-title"
      className="bg-surface text-foreground border-border m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border p-0 text-left font-normal whitespace-normal backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-muted text-[11px] font-semibold tracking-wide uppercase">
              What happened in this trade
            </p>
            <h2 id="explain-title" className="mt-1 text-[15px] leading-snug font-semibold">
              {e.headline}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-foreground grid size-7 shrink-0 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        </div>

        <ol className="mt-5 space-y-4">
          {e.steps.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="bg-foreground/[0.06] grid size-6 shrink-0 place-items-center rounded-full text-[11.5px] font-semibold tabular-nums">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold">{s.title}</p>
                <p className="text-muted mt-0.5 text-[12.5px] leading-relaxed">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>

        {/* Closed in parts: each part, then the rest (nothing for a trade closed in one go). */}
        {partsStory(trade) && (
          <div className="mt-5 [&>section]:p-3">
            <PartsBreakdown trade={trade} />
          </div>
        )}

        <div className="border-border mt-5 rounded-lg border">
          <p className="border-border border-b px-3 py-2 text-[12px] font-semibold">The maths</p>
          <dl className="divide-border divide-y text-[12.5px]">
            {e.maths.map((m, i) => (
              <div
                key={m.label}
                className={cn(
                  "flex items-baseline justify-between gap-3 px-3 py-2",
                  i === e.maths.length - 1 && "font-semibold",
                )}
              >
                <dt className={i === e.maths.length - 1 ? "" : "text-muted"}>{m.label}</dt>
                <dd
                  className={cn(
                    "text-right tabular-nums",
                    m.tone === "profit" && "text-profit",
                    m.tone === "loss" && "text-loss",
                  )}
                >
                  {m.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {e.lesson && (
          <p className="bg-brand/10 mt-4 rounded-lg px-3 py-2.5 text-[12.5px] leading-relaxed">
            <span className="font-semibold">Good to know: </span>
            {e.lesson}
          </p>
        )}
      </div>
    </dialog>
  );
}
