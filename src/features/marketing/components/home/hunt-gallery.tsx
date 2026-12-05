"use client";
/**
 * Homepage Hunt: four real screens, one at a time, with a button for each
 * (they also move on by themselves until you pick one, unless you prefer
 * reduced motion): remembering a setup, the alarm, then and now, your setups.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Screenshot } from "./parts";

const SHOTS = [
  {
    label: "Remember it",
    src: "/home/app/hunt-menu.webp",
    width: 1300,
    height: 812,
    alt: "The Trade chart with its right-click menu open on a candle, showing Remember this setup and I missed a long or a short",
  },
  {
    label: "The alarm",
    src: "/home/app/hunt-alert.webp",
    width: 2000,
    height: 1250,
    alt: "On the Trade screen, Hunt's alarm: There's prey out there, with your moment then next to the chart now, 89% alike, and Hunt it",
  },
  {
    label: "Then and now",
    src: "/home/app/hunt-then-now.webp",
    width: 2000,
    height: 1250,
    alt: "The Hunt page: every time the setup was spotted, and your moment then next to the chart when Hunt spotted it, a missed win of +2R",
  },
  {
    label: "Your setups",
    src: "/home/app/hunt-setups.webp",
    width: 2000,
    height: 1250,
    alt: "Your remembered setups on the Hunt page, with the moment you remembered and how often Hunt has spotted it since",
  },
] as const;

const STEP_MS = 5000;

export function HuntGallery() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => setI((x) => (x + 1) % SHOTS.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [i, auto]);

  const shot = SHOTS[i];
  return (
    <div className="rise-in min-w-0">
      <div
        role="tablist"
        aria-label="Hunt screens"
        className="border-foreground/[0.06] bg-surface mb-3 grid grid-cols-2 gap-1 rounded-2xl border p-1 sm:grid-cols-4"
      >
        {SHOTS.map((s, k) => (
          <button
            key={s.label}
            type="button"
            role="tab"
            aria-selected={k === i}
            onClick={() => {
              setI(k);
              setAuto(false);
            }}
            className={cn(
              "relative overflow-hidden rounded-xl px-3 py-2 text-[13px] font-medium transition-colors",
              k === i ? "bg-foreground/[0.06] text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            {s.label}
            {k === i && auto && (
              <span
                key={`${i}-bar`}
                aria-hidden
                className="bg-brand absolute bottom-0 left-0 h-0.5 animate-[tour-fill_linear_forwards] motion-reduce:hidden"
                style={{ animationDuration: `${STEP_MS}ms` }}
              />
            )}
          </button>
        ))}
      </div>
      <Screenshot
        key={shot.src}
        src={shot.src}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        sizes="(min-width: 1024px) 60vw, 92vw"
      />
    </div>
  );
}
