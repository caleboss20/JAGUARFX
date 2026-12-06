"use client";
/**
 * "Your connection is slow": when live prices arrive late or stop (see
 * market/feed-health.ts), the screen is blurred so you never read a wrong
 * chart or P&L. Meanwhile the engine fills, stops and closes nothing from
 * those prices. When the connection is back, Jaguar replays the real candles
 * (second by second for crypto) and only then shows the true result.
 *
 * Shown on the Trade screen, and on any page while you have open trades or
 * orders on the slow market.
 */
import { Loader2, WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { gapFrom, sourceSlowSince, viewedSymbol } from "@/features/market/feed-health";
import { sourceOf, useFeedHealth } from "@/features/market/live-store";
import { usePaperAccount } from "../paper-engine";

/**
 * Calm by default: a short delay only shows a small note at the bottom (your
 * trades are protected either way). The screen is blurred only for a real
 * hang, or when the computer is offline.
 */
const NOTE_AFTER_MS = 1500;
const BLUR_AFTER_MS = 8_000;
const BLUR_OFFLINE_MS = 2_000;

type View = { mode: "slow" | "note" | "checking"; since: number; offline: boolean } | null;

export function ConnectionPause() {
  const onTrade = usePathname().startsWith("/trade");
  const s = usePaperAccount();
  useFeedHealth(); // keeps the feeds watched, re-renders on every change
  const [view, setView] = useState<View>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);

  const symbols = [...new Set([...s.positions, ...s.pending].map((x) => x.symbol))];
  const key = symbols.join(",");

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const mine = key ? key.split(",") : [];
      const sources = new Set(mine.map(sourceOf));
      // On the Trade screen, the chart's own market counts too (not every feed).
      const chart = onTrade ? viewedSymbol() : null;
      if (chart) sources.add(sourceOf(chart));
      let since: number | undefined;
      for (const src of sources) {
        const t = sourceSlowSince(src);
        if (t !== undefined) since = Math.min(since ?? t, t);
      }
      const checking = mine.some((x) => gapFrom(x) !== undefined);
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      const long =
        since !== undefined && now - since >= (offline ? BLUR_OFFLINE_MS : BLUR_AFTER_MS);
      setView(
        since !== undefined && now - since >= NOTE_AFTER_MS
          ? { mode: long ? "slow" : "note", since, offline }
          : checking
            ? { mode: "checking", since: 0, offline: false }
            : null,
      );
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [key, onTrade]);

  if (!view || (view.mode === "slow" && dismissed === view.since)) return null;
  if (view.mode !== "slow")
    return (
      <div
        role="status"
        className="border-border bg-surface pointer-events-none fixed bottom-5 left-1/2 z-[75] flex -translate-x-1/2 items-center gap-2.5 rounded-full border px-4 py-2 text-[13px] shadow-lg"
      >
        <Loader2 className="text-muted size-4 animate-spin" />
        {view.mode === "note" ? (
          <span>
            <b className="font-semibold">Prices delayed.</b>{" "}
            <span className="text-muted">Your trades wait for live prices.</span>
          </span>
        ) : (
          <span>
            <b className="font-semibold">Connection back.</b>{" "}
            <span className="text-muted">Checking the real prices…</span>
          </span>
        )}
      </div>
    );
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="conn-title"
      aria-describedby="conn-body"
      className="bg-background/55 fixed inset-0 z-[75] grid place-items-center p-6 backdrop-blur-md"
    >
      <div className="border-border bg-surface w-full max-w-md rounded-xl border p-5 shadow-lg">
        <div className="flex items-start gap-3">
          <span className="bg-foreground/[0.06] grid size-9 shrink-0 place-items-center rounded-full">
            <WifiOff className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="conn-title" className="text-[15px] font-semibold tracking-tight">
              {view.offline ? "You're offline" : "Your connection has stopped"}
            </h2>
            <div
              id="conn-body"
              className="text-muted mt-1 space-y-1.5 text-[12.5px] leading-relaxed"
            >
              <p>
                {view.offline
                  ? "Live prices have stopped coming in, so the chart and your profit or loss may be wrong right now."
                  : "No live prices for a while, so the chart and your profit or loss may be wrong right now."}
              </p>
              <p>
                Your trades are safe: nothing is filled, stopped or closed from late prices. When
                the connection is back, Jaguar checks the real prices and shows the true result.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Loader2 className="text-muted size-3.5 animate-spin" />
              <span className="text-muted text-[12px]">Waiting for live prices…</span>
              <button
                type="button"
                onClick={() => setDismissed(view.since)}
                className="text-muted hover:text-foreground ml-auto text-[12px] underline-offset-2 hover:underline"
              >
                Show the screen anyway
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
