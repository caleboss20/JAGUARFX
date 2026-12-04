"use client";

/**
 * The Jaguar Score card: a ring split into the five parts of the score
 * (each slice as big as the points it can give), the level, and each part
 * with its points. Click a part to see how to raise it; the part with the
 * most points to win is open by default.
 */
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { InfoTip } from "@/components/ui/info-tip";
import { cn } from "@/lib/utils";
import { LEVELS, UNLOCK_AT, WINDOW, type JaguarScore, type PartId } from "../jaguar-score";

const R = 70;
const C = 2 * Math.PI * R;
const GAP = 6; // px of ring left empty between slices

function Ring({ data, active }: { data: JaguarScore; active?: PartId }) {
  // Where each slice starts on the ring: the sum of the slices before it.
  const starts = data.parts.map((_, i) =>
    data.parts.slice(0, i).reduce((s, q) => s + (q.max / 100) * C, 0),
  );
  return (
    <svg viewBox="0 0 180 180" className="size-44 -rotate-90" aria-hidden>
      {data.parts.map((p, i) => {
        const len = (p.max / 100) * C - GAP;
        const filled = Math.max(0, len * (p.points / p.max));
        const start = starts[i];
        const dim = active && active !== p.id;
        return (
          <g key={p.id} className={cn("transition-opacity duration-500", dim && "opacity-35")}>
            <circle
              cx="90"
              cy="90"
              r={R}
              fill="none"
              strokeWidth="12"
              strokeLinecap="round"
              className="stroke-foreground/[0.08]"
              strokeDasharray={`${len} ${C}`}
              strokeDashoffset={-start}
            />
            {filled > 0.5 && (
              <circle
                cx="90"
                cy="90"
                r={R}
                fill="none"
                strokeWidth="12"
                strokeLinecap="round"
                className="stroke-brand transition-[stroke-dasharray] duration-1000 ease-out"
                strokeDasharray={`${filled} ${C}`}
                strokeDashoffset={-start}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function ScoreCard({ data }: { data: JaguarScore }) {
  const [open, setOpen] = useState<PartId | undefined>(undefined);
  const current = open ?? data.focus?.id;

  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 font-semibold">
          Jaguar Score
          <InfoTip title="Jaguar Score">
            0 to 100 for how you trade, not only what you made, measured on your last {WINDOW}{" "}
            closed trades: once you pass {WINDOW}, the oldest drops off with each new trade, so it
            shows how you trade now. It unlocks at {UNLOCK_AT} trades and is provisional until{" "}
            {WINDOW}. Discipline (staying inside your guardrails) 30, Plan (checklist ticked, plan
            followed) 25, Execution (stops kept, targets respected) 20, Results (average R, profit
            factor) 15, Review (journal filled in) 10. Levels:{" "}
            {LEVELS.map((l) => `${l.name} ${l.from}+`).join(", ")}.
          </InfoTip>
        </h2>
        {data.score !== undefined && (
          <span className="text-muted border-border rounded-full border px-2.5 py-0.5 text-xs">
            {data.provisional
              ? `Provisional · ${data.trades} of ${WINDOW} trades`
              : `Your last ${WINDOW} trades`}
          </span>
        )}
      </div>

      {data.score === undefined ? (
        <div className="flex flex-1 flex-col py-4">
          <p className="font-medium">
            Unlocks at {UNLOCK_AT} trades{" "}
            <span className="text-muted font-normal">
              · {data.trades} of {UNLOCK_AT}
            </span>
          </p>
          <div className="bg-foreground/[0.08] mt-2 h-2 overflow-hidden rounded-full">
            <div
              className="bg-brand h-full rounded-full transition-[width] duration-1000 ease-out"
              style={{ width: `${(data.trades / UNLOCK_AT) * 100}%` }}
            />
          </div>
          <p className="text-muted mt-3 text-sm leading-relaxed">
            A score needs enough trades to mean something. After {UNLOCK_AT} closed trades you get a
            provisional score; at {WINDOW} it&apos;s steady and always covers your latest {WINDOW},
            so it shows who you are as a trader now.
          </p>
          <p className="mt-5 text-xs font-semibold tracking-wider uppercase">What it measures</p>
          <ul className="mt-2 space-y-2 text-sm">
            {data.parts.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>{p.label}</span>
                <span className="text-muted tabular-nums">{p.max} pts</span>
              </li>
            ))}
          </ul>
          <Link
            href="/trade"
            className="bg-brand mt-6 inline-flex h-9 w-fit items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-white"
          >
            Go to Trade <ArrowRight className="size-4" />
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-5">
            <div className="relative shrink-0">
              <Ring data={data} active={open} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-semibold tabular-nums">{data.score}</span>
                <span className="text-muted text-xs">of 100</span>
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-brand-ink text-xs font-semibold tracking-wider uppercase">Level</p>
              <p className="text-2xl font-semibold">{data.level?.name}</p>
              <p className="text-muted mt-1 text-sm leading-snug">{data.level?.text}</p>
            </div>
          </div>

          <ul className="mt-5 space-y-1">
            {data.parts.map((p) => {
              const isOpen = current === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? undefined : p.id)}
                    aria-expanded={isOpen}
                    className={cn(
                      "w-full rounded-lg px-2.5 py-2 text-left transition-colors",
                      isOpen ? "bg-foreground/[0.05]" : "hover:bg-foreground/[0.03]",
                    )}
                  >
                    <span className="flex items-center justify-between text-sm">
                      <span className="font-medium">{p.label}</span>
                      <span className="tabular-nums">
                        {Math.round(p.points)}
                        <span className="text-muted">/{p.max}</span>
                      </span>
                    </span>
                    <span className="bg-foreground/[0.08] mt-1.5 block h-1.5 overflow-hidden rounded-full">
                      <span
                        className="bg-brand block h-full rounded-full transition-[width] duration-1000 ease-out"
                        style={{ width: `${(p.points / p.max) * 100}%` }}
                      />
                    </span>
                    {isOpen && (
                      <span className="text-muted mt-2 block text-[13px] leading-snug">
                        {p.tip}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {data.focus && (
            <div className="bg-brand/[0.08] mt-4 flex gap-2.5 rounded-xl p-3 text-sm">
              <Sparkles className="text-brand-ink mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                <span className="font-semibold">Fastest way up: {data.focus.label}</span>{" "}
                <span className="text-muted">(up to +{data.focus.gain} points).</span>{" "}
                {data.focus.tip}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
