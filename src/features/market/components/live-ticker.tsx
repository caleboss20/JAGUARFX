"use client";
/**
 * Live price strip ("live news" style ticker). CLIENT Component.
 *
 * "Server first, then live":
 *   1. The server renders it with `initialQuotes`, so real prices are in the HTML.
 *   2. In the browser, prices come from the shared live store (one WebSocket,
 *      see live-store.ts) and flash green/red on every change.
 *
 * Behaviour:
 *   - Scrolls left continuously and loops forever.
 *   - Pauses while hovered / touched / focused; can still be swiped by hand.
 *   - Slower for users who enable "reduce motion" (it stays pausable, which
 *     is what accessibility guidelines require for auto-moving content).
 */
import { useEffect, useRef } from "react";
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { seedQuotes, useLiveTick } from "../live-store";
import type { Quote } from "../types";

/** Auto-scroll speed in pixels per second. */
const SCROLL_SPEED = 40;

export function LiveTicker({ initialQuotes }: { initialQuotes: Quote[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  // A ref (not state) because changing it must NOT re-render the component.
  const pausedRef = useRef(false);

  // Give the live store the server's prices so every live component starts with real numbers.
  useEffect(() => seedQuotes(initialQuotes), [initialQuotes]);

  // ---- Auto-scroll ----
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const speed = reduceMotion ? SCROLL_SPEED / 2 : SCROLL_SPEED;

    let frameId: number;
    let lastTime = performance.now();
    // Track position as a float: scrollLeft rounds to whole pixels, which would
    // make slow speeds stall.
    let position = scroller.scrollLeft;

    const step = (now: number) => {
      const seconds = (now - lastTime) / 1000;
      lastTime = now;

      if (pausedRef.current) {
        // While paused the user may scroll by hand. Continue from wherever they left it.
        position = scroller.scrollLeft;
      } else {
        position += speed * seconds;
        // The list is rendered twice. Past the first copy, jump back by exactly
        // one copy: identical content = seamless loop.
        const oneCopyWidth = scroller.scrollWidth / 2;
        if (position >= oneCopyWidth) position -= oneCopyWidth;
        scroller.scrollLeft = position;
      }

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, []);

  const pause = () => (pausedRef.current = true);
  const resume = () => (pausedRef.current = false);

  return (
    <div className="flex items-center">
      <div
        ref={scrollerRef}
        onPointerEnter={pause}
        onPointerLeave={resume}
        onTouchStart={pause}
        onTouchEnd={resume}
        onFocus={pause}
        onBlur={resume}
        // no-scrollbar: scrollable but the bar is hidden. mask-image fades both edges.
        className="no-scrollbar min-w-0 flex-1 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_48px,black_calc(100%-48px),transparent)]"
      >
        <div className="flex w-max">
          <TickerList quotes={initialQuotes} />
          {/* Second copy for the seamless loop; hidden from screen readers. */}
          <TickerList quotes={initialQuotes} aria-hidden />
        </div>
      </div>
    </div>
  );
}

function TickerList({ quotes, ...props }: { quotes: Quote[]; "aria-hidden"?: boolean }) {
  return (
    <ul className="tabular flex shrink-0 gap-10 py-3 pr-10 text-sm whitespace-nowrap" {...props}>
      {quotes.map((q) => (
        <TickerItem key={q.symbol} initial={q} />
      ))}
    </ul>
  );
}

/** One symbol. Reads live data for ITS symbol only, so it re-renders on its own. */
function TickerItem({ initial }: { initial: Quote }) {
  const live = useLiveTick(initial.symbol);
  const price = live?.price ?? initial.price;
  const change = live?.changePercent24h ?? initial.changePercent24h;

  return (
    <li className="flex items-center gap-2.5">
      <span className="font-semibold">{initial.displayName}</span>
      {/*
        `key={price}` re-mounts this span whenever the price changes, which
        restarts the CSS flash animation (green if up, red if down).
      */}
      <span
        key={price}
        className={cn(
          "text-foreground/85 rounded-sm px-1",
          live?.direction === "up" && "animate-flash-up",
          live?.direction === "down" && "animate-flash-down",
        )}
      >
        {formatPrice(price)}
      </span>
      <span className={cn("font-medium", change >= 0 ? "text-profit" : "text-loss")}>
        {formatPercent(change)}
      </span>
    </li>
  );
}
