"use client";
/**
 * "Your take profit is close": on every page, while Jaguar is open, it tells
 * you once when an open trade has come most of the way to its target (80%
 * by default). Then you can still move the target if the move has more room,
 * even if you forgot to set an alert. Settings switches it off or changes
 * how close.
 */
import { ArrowRight, Target, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getLiveTick, onLiveTicks } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import { formatQuote } from "@/lib/format";
import { alertForPrice, stopAlarm } from "../alerts";
import { activeAccountInfo, getPaperState, usePaperAccount, type Position } from "../paper-engine";
import { dueNearTarget, TARGET_NEAR_AT_PREF, TARGET_NEAR_PREF } from "../target-near";
import { useLocalPref } from "../use-local-pref";

const TOLD_KEY = "jaguar-target-near-told";
const SHOW_MS = 90_000;

function readTold(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(TOLD_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function saveTold(told: Set<string>, open: Position[]) {
  // Keep only keys of trades still open.
  const ids = new Set(open.map((p) => p.id));
  const kept = [...told].filter((k) => ids.has(k.split(":")[0]));
  try {
    localStorage.setItem(TOLD_KEY, JSON.stringify(kept));
  } catch {}
}

type Card = { key: string; p: Position; pct: number };

export function TargetNearWatcher() {
  const [on] = useLocalPref<boolean>(TARGET_NEAR_PREF, true);
  const [at] = useLocalPref<number>(TARGET_NEAR_AT_PREF, 80);
  const { positions } = usePaperAccount();
  const watching = on && positions.some((p) => p.takeProfit !== undefined);
  const [cards, setCards] = useState<Card[]>([]);

  const close = (key: string) => {
    stopAlarm(key);
    setCards((c) => c.filter((x) => x.key !== key));
  };

  useEffect(() => {
    if (!watching) return;
    return onLiveTicks(() => {
      if (activeAccountInfo().challenge) return; // challenges: only what the firm shows
      const open = getPaperState().positions;
      const told = readTold();
      const due = dueNearTarget(open, (s) => getLiveTick(s)?.price, at, told);
      if (!due.length) return;
      for (const d of due) {
        told.add(d.key);
        const name = marketInfo(d.p.symbol)?.displayName ?? d.p.symbol;
        alertForPrice(
          "Your take profit is close",
          `${name} is ${Math.round(d.progress * 100)}% of the way to your target. Move it now if the move has more room.`,
          d.key,
          `/trade?symbol=${encodeURIComponent(d.p.symbol)}`,
        );
        window.setTimeout(() => close(d.key), SHOW_MS);
      }
      saveTold(told, open);
      setCards((c) =>
        [
          ...c,
          ...due.map((d) => ({ key: d.key, p: d.p, pct: Math.round(d.progress * 100) })),
        ].slice(-3),
      );
    });
  }, [watching, at]);

  if (!cards.length) return null;
  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed top-4 right-4 z-[60] flex w-80 flex-col gap-2"
    >
      {cards.map(({ key, p, pct }) => {
        const name = marketInfo(p.symbol)?.displayName ?? p.symbol;
        return (
          <div
            key={key}
            role="alert"
            className="border-border bg-surface animate-fade-up pointer-events-auto rounded-lg border p-3 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <span className="bg-brand grid size-7 shrink-0 place-items-center rounded-full">
                <Target className="size-3.5 text-white" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-muted text-[11px] font-medium">Your take profit is close</p>
                <p className="text-[13px] font-semibold">
                  {name} {p.side === "buy" ? "long" : "short"}: {pct}% of the way
                </p>
                <p className="text-muted mt-0.5 text-xs leading-snug">
                  Target {formatQuote(p.takeProfit!)}. Happy with it? Leave it. Room for more? Move
                  it now, before it closes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => close(key)}
                aria-label="Close"
                className="text-muted hover:text-foreground -mt-0.5 -mr-0.5 grid size-6 place-items-center rounded"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="mt-2.5 flex gap-2">
              <Link
                href={`/trade?symbol=${encodeURIComponent(p.symbol)}`}
                onClick={() => close(key)}
                className="bg-brand text-brand-foreground flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-semibold hover:opacity-90"
              >
                Open the trade <ArrowRight className="size-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => close(key)}
                className="border-border hover:bg-foreground/5 h-8 rounded-md border px-3 text-xs font-medium"
              >
                Leave it
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
