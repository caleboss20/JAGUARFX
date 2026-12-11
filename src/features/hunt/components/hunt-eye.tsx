"use client";
/**
 * The jaguar eye on the chart: Hunt, quietly studying the chart you're on.
 *   no setups here   a dim eye; click to learn how to show Hunt a setup
 *   watching         a calm eye that blinks now and then
 *   setup forming    "Setup forming 72%": the closest setup's shape match
 *   prey found       amber: "Prey: <setup>", opens it in Hunt
 * A small icon in the chart's top bar, so it never covers the candles.
 */
import { isPicture } from "../hunt";
import { Eye, EyeOff } from "lucide-react";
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
}: {
  symbol: string;
  interval: string;
  /** The chart's candles, oldest first (the last one may still be forming). */
  getBars: () => Bar[];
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

  // A small eye in the chart's top bar: the chart itself stays clear.
  const eye = (title: string, look: string, icon: ReactNode, href = "/hunt") => (
    <Link
      href={href}
      aria-label={title}
      title={title}
      className={cn(
        "hover:bg-foreground/5 grid size-7 place-items-center rounded-md transition-colors",
        look,
      )}
    >
      {icon}
    </Link>
  );

  if (prey && preySetup)
    return eye(
      preySetup.avoid
        ? `Careful: this chart looks like "${preySetup.name}", a setup you marked as bad.`
        : `Hunt spotted your setup "${preySetup.name}" on this chart. Open it.`,
      preySetup.avoid
        ? "bg-foreground text-background hover:bg-foreground/90"
        : "bg-brand hover:bg-brand/90 text-white",
      <Eye className="size-4" />,
      `/hunt?match=${encodeURIComponent(prey.id)}`,
    );
  if (!on)
    return eye(
      "Hunt is resting. Open Hunt to wake it.",
      "text-muted",
      <EyeOff className="size-4" />,
    );
  if (!here.length || !watchable(interval))
    return eye(
      !watchable(interval)
        ? "Hunt watches the standard timeframes from 1 minute up."
        : "Hunt isn't watching this chart. Right-click a candle and pick \u201cRemember this setup\u201d.",
      "text-muted",
      <Eye className="size-4 opacity-50" />,
    );
  const forming = best && best.score >= FORMING;
  return eye(
    forming
      ? `The last candles look ${best.score}% like "${best.name}". Hunt alerts you when it plays out.`
      : `Hunt is watching ${here.length} of your setups on this chart.`,
    forming ? "text-brand-ink" : "text-muted hover:text-foreground",
    <Eye className="hunt-blink size-4" />,
  );
}
