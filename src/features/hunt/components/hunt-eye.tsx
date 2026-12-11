"use client";
/**
 * The jaguar eye on the chart: Hunt, quietly studying the chart you're on.
 *   no setups here   a dim eye; click to learn how to show Hunt a setup
 *   watching         a calm eye that blinks now and then
 *   setup forming    "Setup forming 72%": the closest setup's shape match
 *   prey found       amber: "Prey: <setup>", opens it in Hunt
 * Small and in the corner, so it never covers the candles.
 */
import { isPicture } from "../hunt";
import { Eye, EyeOff, ImagePlus } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { intervalSpec } from "@/features/market/symbols";
import { cn } from "@/lib/utils";
import { shapeScore, type Bar } from "../hunt";
import { useHunt } from "../hunt-store";
import { watchable } from "./hunt-watcher";

/** Shape score shown as "forming" (below a full match, above noise). */
const FORMING = 55;

export function HuntEye({
  symbol,
  interval,
  getBars,
  onAddToStrategy,
  aside = false,
}: {
  symbol: string;
  interval: string;
  /** The chart's candles, oldest first (the last one may still be forming). */
  getBars: () => Bar[];
  /** One tap: save a picture of this chart to your strategy. */
  onAddToStrategy?: () => void;
  /** Leave room for the chart's own logo in the corner (the new chart). */
  aside?: boolean;
}) {
  const { setups, matches, on } = useHunt();
  const here = setups.filter((s) => s.symbol === symbol && s.interval === interval);
  const [best, setBest] = useState<{ score: number; name: string } | null>(null);
  const [clock, setClock] = useState(0);

  // Every few seconds: how close is the chart to one of your setups?
  const hereKey = here.map((s) => s.id).join(",");
  useEffect(() => {
    if (!on || !hereKey) return;
    const check = () => {
      setClock(Date.now());
      const bars = getBars().slice(0, -1); // closed candles only
      let top: { score: number; name: string } | null = null;
      for (const s of here) {
        if (isPicture(s)) continue; // no candles to compare
        const score = shapeScore(s.bars.slice(0, s.at + 1), bars);
        if (!top || score > top.score) top = { score, name: s.name };
      }
      setBest(top);
    };
    check();
    const id = window.setInterval(check, 5_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hereKey stands in for `here`
  }, [hereKey, on, getBars]);

  const ms = intervalSpec(interval)?.ms ?? 60_000;
  const prey = matches.find(
    (m) =>
      m.symbol === symbol &&
      m.interval === interval &&
      m.status === "new" &&
      clock - m.firedAt < Math.max(2 * ms, 120_000),
  );
  const preySetup = prey && setups.find((s) => s.id === prey.setupId);

  const base =
    "flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors";
  // Next to a spotted or forming setup: save it to your strategy in one tap.
  const wrap = (chip: ReactNode, offerAdd: boolean) => (
    <div
      className={cn(
        "absolute bottom-9 z-[6] flex items-center gap-1.5",
        aside ? "left-11" : "left-2",
      )}
    >
      {chip}
      {offerAdd && onAddToStrategy && (
        <button
          type="button"
          onClick={onAddToStrategy}
          title="Save a picture of this chart to your strategy, under What a good setup looks like"
          className={cn(
            base,
            "border-border bg-surface/90 text-muted hover:text-foreground hover:border-foreground/30",
          )}
        >
          <ImagePlus className="size-3.5" /> Add to my strategy
        </button>
      )}
    </div>
  );

  if (prey && preySetup)
    return wrap(
      <Link
        href={`/hunt?match=${encodeURIComponent(prey.id)}`}
        className={cn(base, "border-brand bg-brand text-white")}
        title="Hunt spotted your setup on this chart. Open it."
      >
        <Eye className="size-3.5" /> Prey: {preySetup.name}
      </Link>,
      true,
    );

  if (!here.length || !watchable(interval))
    return wrap(
      <Link
        href="/hunt"
        aria-label="Hunt"
        title={
          !watchable(interval)
            ? "Hunt watches the standard timeframes from 1 minute up."
            : "Hunt isn't watching this chart. Right-click a candle and pick \u201cRemember this setup\u201d."
        }
        className={cn(base, "border-border bg-surface/90 text-muted hover:text-foreground px-1.5")}
      >
        <Eye className="size-3.5 opacity-60" />
      </Link>,
      false,
    );

  if (!on)
    return wrap(
      <Link href="/hunt" className={cn(base, "border-border bg-surface/90 text-muted")}>
        <EyeOff className="size-3.5" /> Hunt is resting
      </Link>,
      false,
    );

  const forming = best && best.score >= FORMING;
  return wrap(
    <Link
      href="/hunt"
      title={
        forming
          ? `The last candles look ${best.score}% like "${best.name}". Hunt alerts you when it plays out.`
          : `Hunt is watching ${here.length} of your setups on this chart.`
      }
      className={cn(
        base,
        "bg-surface/90 hover:text-foreground",
        forming ? "border-brand text-brand-ink" : "border-border text-muted",
      )}
    >
      <Eye className="hunt-blink size-3.5" />
      {forming ? (
        <>
          Setup forming <span className="tabular">{best.score}%</span>
        </>
      ) : (
        <>Watching {here.length}</>
      )}
    </Link>,
    !!forming,
  );
}
