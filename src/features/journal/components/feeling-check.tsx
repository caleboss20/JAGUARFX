"use client";
/**
 * "How do you feel after this trade?" — a small card that swings in from the
 * right into the middle of the screen right after a trade closes. One click
 * on an emoji saves it to that trade's journal review ("How did you feel
 * getting out?") and the card goes away. Skip closes it without saving.
 *
 * Why: noticing your feelings right after a trade (relief, anger, greed) is
 * how you catch revenge trading and overconfidence early.
 * Optional: "Stop asking" here, or the switch in Settings, turns it off.
 */
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { onEngineEvent } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { FEELINGS, updateReview } from "../journal-store";

/** Same key as WIN_CARD_PREF in win-card.tsx (kept here to avoid an import loop). */
const WIN_CARD_PREF = "jaguar-win-card";

export const FEELING_CHECK_PREF = "jaguar-feeling-check";

type Ask = { tradeId: string; title: string; detail: string };

export function FeelingCheck() {
  const [enabled, setEnabled] = useLocalPref<boolean>(FEELING_CHECK_PREF, true);
  const [winCard] = useLocalPref<boolean>(WIN_CARD_PREF, true);
  const [ask, setAsk] = useState<Ask | null>(null);

  useEffect(() => {
    if (!enabled) return;
    return onEngineEvent((e) => {
      // Wins: the win card asks this question itself (one card, not two).
      if (winCard && e.tone === "profit") return;
      if (e.tradeId) setAsk({ tradeId: e.tradeId, title: e.title, detail: e.detail });
    });
  }, [enabled, winCard]);

  // Escape = skip
  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAsk(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ask]);

  if (!ask || !enabled) return null;

  function pick(feeling: string) {
    updateReview(ask!.tradeId, { feelingOut: feeling });
    setAsk(null);
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-start justify-center pt-[22vh]">
      <div
        key={ask.tradeId}
        role="dialog"
        aria-label="How do you feel after this trade?"
        className="border-border bg-surface animate-swing-in pointer-events-auto w-[360px] rounded-2xl border p-4 shadow-2xl motion-reduce:animate-none"
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">How do you feel after this trade?</p>
            <p className="text-muted text-[11.5px]">
              {ask.title} · {ask.detail.replace(" · saved to your journal", "")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAsk(null)}
            aria-label="Skip"
            className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 shrink-0 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {FEELINGS.map((f) => {
            const [emoji, ...word] = f.split(" ");
            return (
              <button
                key={f}
                type="button"
                onClick={() => pick(f)}
                className="hover:bg-brand/10 flex flex-col items-center gap-0.5 rounded-xl py-2 transition-transform hover:scale-105 active:scale-95"
              >
                <span className="text-[26px] leading-none" aria-hidden>
                  {emoji}
                </span>
                <span className="text-[11px] font-medium">{word.join(" ")}</span>
              </button>
            );
          })}
        </div>
        <div className="text-muted mt-2 flex items-center justify-between text-[11px]">
          <span>Saved to this trade in your journal.</span>
          <button
            type="button"
            onClick={() => setEnabled(false)}
            className="hover:text-foreground underline-offset-2 hover:underline"
          >
            Stop asking
          </button>
        </div>
      </div>
    </div>
  );
}
