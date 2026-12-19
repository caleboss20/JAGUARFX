"use client";
/**
 * Small helpers on top of the chart, like TradingView's:
 *
 *   HistoryStart    a little jaguar where the market's history begins (their dinosaur)
 *   BackToPlace     back and forward arrows through the places you've looked at
 *   Watermark       your own text behind the candles: size, fade, blur, bold
 *   CrosshairPlus   a + beside the price under the mouse: alert or line there
 *
 * Positions come from the chart (chart-api.ts), so they work on every engine.
 */
import { BellPlus, ChevronsLeft, ChevronsRight, Minus, Plus, Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BackdropDraw, CandleSeries, ChartApi } from "@/features/charting/chart-api";
import { priceDecimals } from "@/lib/format";
import { Slider } from "@/components/ui/slider";
import { parseStored } from "@/lib/stored";
import { cn } from "@/lib/utils";
import { useLocalPref } from "../use-local-pref";

/** The chart, fetched when needed (it changes when the chart is rebuilt: `gen`). */
export type Apis = {
  get: () => { chart: ChartApi | null; candles: CandleSeries | null };
  gen: number;
};

/** Runs `f` whenever the view moves (scroll, zoom, new candles), at most once a frame. */
function useViewChange(apis: Apis, f: () => void) {
  const fn = useRef(f);
  useEffect(() => {
    fn.current = f;
  });
  useEffect(() => {
    const { chart, candles } = apis.get();
    if (!chart || !candles) return;
    let frame = 0;
    const run = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        fn.current();
      });
    };
    const ts = chart.timeScale();
    ts.subscribeVisibleLogicalRangeChange(run);
    candles.subscribeDataChanged(run);
    run();
    return () => {
      cancelAnimationFrame(frame);
      ts.unsubscribeVisibleLogicalRangeChange(run);
      candles.unsubscribeDataChanged(run);
    };
  }, [apis, apis.gen]);
}

// ---------------------------------------------------------------------------
// The jaguar at the start of history
// ---------------------------------------------------------------------------

/** Where the history Jaguar has for this market begins: nothing older behind it. */
export function HistoryStart(apis: Apis) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useViewChange(apis, () => {
    const ts = apis.get().chart?.timeScale();
    const x0 = ts?.logicalToCoordinate(0);
    if (!ts || x0 === null || x0 === undefined || !apis.get().candles?.data().length)
      return setAt(null);
    const x = x0 - Math.max(ts.spacing(), 6) - 16;
    setAt(x > 4 && x < ts.width() ? { x, y: ts.height() + 4 } : null);
  });
  if (!at) return null;
  return (
    <div
      className="text-muted/70 pointer-events-auto absolute z-[4]"
      style={{ left: at.x - 18, bottom: at.y }}
      title="This is where the history for this market begins: there are no older candles."
    >
      <JaguarMark className="h-6 w-9" />
    </div>
  );
}

/** A small walking jaguar, side on, with a few spots. */
export function JaguarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 30" className={className} aria-label="Start of history" role="img">
      <path
        fill="currentColor"
        d="M7 13c2-4 6-6 11-6h12c3 0 5-2 7-3l2-2 1 3 2-1 0 3c2 1 3 3 3 5 0 2-2 3-4 3h-2l-1 3v8h-3l-1-6-3 1v5h-3l-1-6h-8l-2 6h-3l1-7c-2 0-3-1-4-2-1 3-3 5-6 5-2 0-3-1-3-2l1-1c2 0 4-1 5-4z"
      />
      <g className="fill-surface">
        <circle cx="16" cy="12" r="1.3" />
        <circle cx="21" cy="15" r="1.3" />
        <circle cx="26" cy="11" r="1.3" />
        <circle cx="30" cy="15" r="1.2" />
        <circle cx="41" cy="8" r="0.9" />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Back to where you were
// ---------------------------------------------------------------------------

/** A place on the chart, by candle time, so it survives older candles loading in front. */
type Place = { time: number; offset: number; span: number };

/** Still for this long = you meant to be here. */
const SETTLE_MS = 1500;

/** Places kept to go back and forward through. */
const KEEP = 20;

/**
 * Two arrows, like a browser's back and forward: left takes you back to where
 * you were before you moved the chart, right forward again. They show once
 * you've moved somewhere.
 */
export function BackToPlace(apis: Apis) {
  const settled = useRef<Place | null>(null);
  const timer = useRef(0);
  /** Moving away from `settled` right now (one step back per move, not per frame). */
  const leaving = useRef(false);
  const restoring = useRef(false);
  /** The view last time we looked. */
  const seen = useRef<Place | null>(null);
  const [past, setPast] = useState<Place[]>([]);
  const [future, setFuture] = useState<Place[]>([]);

  const here = (): Place | null => {
    const ts = apis.get().chart?.timeScale();
    const r = ts?.getVisibleLogicalRange();
    const data = apis.get().candles?.data() ?? [];
    if (!r || !data.length) return null;
    const i = Math.max(0, Math.min(data.length - 1, Math.floor(r.from)));
    return { time: data[i].time, offset: r.from - i, span: r.to - r.from };
  };
  const indexOf = (time: number) => {
    const data = apis.get().candles?.data() ?? [];
    let lo = 0;
    let hi = data.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (data[mid].time <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  /** Far enough to count as a new place (not a new candle nudging the view). */
  const far = (a: Place, b: Place) =>
    Math.abs(indexOf(a.time) + a.offset - (indexOf(b.time) + b.offset)) > a.span / 4 ||
    b.span > a.span * 1.5 ||
    b.span < a.span / 1.5;

  useViewChange(apis, () => {
    const now = here();
    if (!now) return;
    if (restoring.current) {
      restoring.current = false;
      settled.current = now;
      seen.current = now;
      leaving.current = false;
      return;
    }
    // Live prices fire this several times a second: only a real move counts.
    const last = seen.current;
    const moved =
      !last ||
      last.time !== now.time ||
      Math.abs(last.offset - now.offset) > 0.05 ||
      Math.abs(last.span - now.span) > 0.05;
    seen.current = now;
    if (!moved) return;
    const from = settled.current;
    if (from && !leaving.current && far(from, now)) {
      leaving.current = true;
      setPast((p) => [...p, from].slice(-KEEP));
      setFuture([]);
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      settled.current = here();
      leaving.current = false;
    }, SETTLE_MS);
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const go = (to: Place) => {
    const ts = apis.get().chart?.timeScale();
    if (!ts) return;
    const start = indexOf(to.time) + to.offset;
    restoring.current = true;
    ts.setVisibleLogicalRange({ from: start, to: start + to.span });
  };
  const back = () => {
    const to = past.at(-1);
    const now = here();
    if (!to) return;
    setPast((p) => p.slice(0, -1));
    if (now) setFuture((f) => [...f, now].slice(-KEEP));
    go(to);
  };
  const forward = () => {
    const to = future.at(-1);
    const now = here();
    if (!to) return;
    setFuture((f) => f.slice(0, -1));
    if (now) setPast((p) => [...p, now].slice(-KEEP));
    go(to);
  };

  if (!past.length && !future.length) return null;
  const arrow = "grid size-7 place-items-center rounded-full transition-colors disabled:opacity-30";
  return (
    <div
      className="border-border bg-surface/95 absolute bottom-16 z-[7] flex items-center gap-0.5 rounded-full border p-0.5 shadow-sm"
      style={{ right: (apis.get().chart?.axisWidth() ?? 60) + 12 }}
    >
      <button
        type="button"
        onClick={back}
        disabled={!past.length}
        aria-label="Back to where you were"
        title="Back to where you were before you moved the chart"
        className={cn(arrow, "hover:bg-foreground/5")}
      >
        <ChevronsLeft className="size-4" />
      </button>
      <button
        type="button"
        onClick={forward}
        disabled={!future.length}
        aria-label="Forward again"
        title="Forward again, to where you went back from"
        className={cn(arrow, "hover:bg-foreground/5")}
      >
        <ChevronsRight className="size-4" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Your own text behind the candles
// ---------------------------------------------------------------------------

export type WatermarkLook = {
  text: string;
  /** An optional smaller second line under the text (TradingView shows the market's full name there). */
  subtitle: string;
  /** Font size in px. */
  size: number;
  /** 0-100: how visible. */
  opacity: number;
  /** Blur in px. */
  blur: number;
  bold: boolean;
};
export const WATERMARK_PREF = "jaguar-chart-watermark";
/**
 * Each market has its own background text: set "BTC/USD" on Bitcoin and it
 * stays on Bitcoin. (Before 12 Dec 2026 one text showed on every market.)
 */
export const watermarkKey = (symbol: string) => `${WATERMARK_PREF}:${symbol}`;
const NO_WATERMARK: WatermarkLook = {
  text: "",
  subtitle: "",
  size: 72,
  opacity: 12,
  blur: 0,
  bold: true,
};
/** The longest text you can set on each line (it has to fit behind the candles). */
const WATERMARK_MAX_CHARS = 40;
/** The second line's size as a share of the first, and the gap between them. */
const SUBTITLE_SCALE = 0.42;
const LINE_GAP = 0.18;

export function readWatermark(raw: string): WatermarkLook {
  const v = parseStored<Partial<WatermarkLook>>(raw, {});
  const num = (n: unknown, lo: number, hi: number, or: number) =>
    typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or;
  return {
    text: typeof v.text === "string" ? v.text.slice(0, WATERMARK_MAX_CHARS) : "",
    subtitle: typeof v.subtitle === "string" ? v.subtitle.slice(0, WATERMARK_MAX_CHARS) : "",
    size: num(v.size, 16, 200, NO_WATERMARK.size),
    opacity: num(v.opacity, 3, 60, NO_WATERMARK.opacity),
    blur: num(v.blur, 0, 12, 0),
    bold: v.bold !== false,
  };
}

/** Paints the text in the middle of the price pane, behind the candles. */
export function useWatermark(apis: Apis, look: WatermarkLook, color: string) {
  const lookRef = useRef(look);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    lookRef.current = look;
    redraw.current();
  }, [look]);
  useEffect(() => {
    const { chart, candles } = apis.get();
    if (!candles || !chart) return;
    const draw: BackdropDraw = (g, ratio) => {
      const l = lookRef.current;
      const sub = l.subtitle.trim();
      if (!l.text.trim() && !sub) return;
      const ts = chart.timeScale();
      g.save();
      g.globalAlpha = l.opacity / 100;
      g.fillStyle = color;
      if (l.blur) g.filter = `blur(${l.blur * ratio}px)`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const x = (ts.width() / 2) * ratio;
      const maxWidth = ts.width() * ratio * 0.9;
      // ts.height() is the time axis under the prices: centre on what is above it.
      const middle = (g.canvas.height - ts.height() * ratio) / 2;
      const big = l.text.trim() ? l.size * ratio : 0;
      const small = sub ? l.size * SUBTITLE_SCALE * ratio : 0;
      const gap = big && small ? l.size * LINE_GAP * ratio : 0;
      // The two lines together sit in the middle.
      const top = middle - (big + gap + small) / 2;
      if (big) {
        g.font = `${l.bold ? 700 : 400} ${big}px ui-sans-serif, system-ui, sans-serif`;
        g.fillText(l.text, x, top + big / 2, maxWidth);
      }
      if (small) {
        g.font = `${l.bold ? 600 : 400} ${small}px ui-sans-serif, system-ui, sans-serif`;
        g.fillText(sub, x, top + big + gap + small / 2, maxWidth);
      }
      g.restore();
    };
    redraw.current = candles.drawBehind(draw);
    return () => {
      redraw.current = () => {};
    };
  }, [apis, apis.gen, color]);
}

/** The toolbar button and its settings. */
export function WatermarkMenu({
  symbol,
  market,
  marketName,
}: {
  symbol: string;
  market: string;
  /** The market's full name ("Bitcoin / U.S. Dollar"), offered for the second line. */
  marketName?: string;
}) {
  const [raw, setRaw] = useLocalPref<string>(watermarkKey(symbol), "");
  const look = readWatermark(raw);
  const set = (patch: Partial<WatermarkLook>) => setRaw(JSON.stringify({ ...look, ...patch }));
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const slider = (label: string, key: "size" | "opacity" | "blur", min: number, max: number) => (
    <div className="flex h-6 items-center gap-2.5 text-[12px]">
      <span className="text-muted w-12 shrink-0">{label}</span>
      <Slider
        value={look[key]}
        min={min}
        max={max}
        onChange={(v) => set({ [key]: v })}
        label={`Background text: ${label.toLowerCase()}`}
      />
      <span className="tabular text-muted w-7 text-right">{look[key]}</span>
    </div>
  );
  return (
    <div ref={ref} className="relative @max-[40rem]:static">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Text on the chart background"
        title="Text on the chart background for this market: its name or anything, faded behind the candles"
        className={cn(
          "grid size-7 place-items-center rounded-md transition-colors",
          open || look.text || look.subtitle
            ? "text-foreground bg-foreground/5"
            : "text-muted hover:text-foreground hover:bg-foreground/5",
        )}
      >
        <Type className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-64 max-w-[100cqw] space-y-2 rounded-lg border p-2.5 shadow-lg">
          <p className="text-[12.5px] font-semibold">Text on the chart background</p>
          <p className="text-muted -mt-1.5 text-[11px]">For {market} only.</p>
          <div className="flex gap-1.5">
            <input
              value={look.text}
              onChange={(e) => set({ text: e.target.value.slice(0, WATERMARK_MAX_CHARS) })}
              placeholder="e.g. BTC/USD or my plan"
              aria-label="Background text"
              className="border-border bg-surface focus:border-brand h-8 min-w-0 flex-1 rounded-md border px-2 text-[12.5px] outline-none"
            />
            <button
              type="button"
              onClick={() => set({ text: market })}
              className="border-border hover:bg-foreground/5 h-8 shrink-0 rounded-md border px-2 text-[11.5px]"
            >
              Market
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              value={look.subtitle}
              onChange={(e) => set({ subtitle: e.target.value.slice(0, WATERMARK_MAX_CHARS) })}
              placeholder="Second line (optional)"
              aria-label="Background text, second line"
              className="border-border bg-surface focus:border-brand h-8 min-w-0 flex-1 rounded-md border px-2 text-[12.5px] outline-none"
            />
            {marketName && (
              <button
                type="button"
                onClick={() => set({ subtitle: marketName })}
                title={`Use "${marketName}"`}
                className="border-border hover:bg-foreground/5 h-8 shrink-0 rounded-md border px-2 text-[11.5px]"
              >
                Name
              </button>
            )}
          </div>
          {slider("Size", "size", 16, 200)}
          {slider("Visible", "opacity", 3, 60)}
          {slider("Blur", "blur", 0, 12)}
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={look.bold}
                onChange={(e) => set({ bold: e.target.checked })}
              />
              Bold
            </label>
            {(look.text || look.subtitle) && (
              <button
                type="button"
                onClick={() => set({ text: "", subtitle: "" })}
                className="text-muted hover:text-foreground text-[11.5px] underline-offset-2 hover:underline"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The + beside the price under the mouse
// ---------------------------------------------------------------------------

export function CrosshairPlus({
  apis,
  box,
  format,
  onAlert,
  onLine,
  orderAt,
  onOrder,
}: {
  apis: Apis;
  /** The chart's box: the + follows the mouse inside it. */
  box: React.RefObject<HTMLDivElement | null>;
  format: (price: number) => string;
  /** Missing in analysis mode and backtests (no alerts there). */
  onAlert?: (price: number) => void;
  onLine: (price: number) => void;
  /**
   * Which order buying or selling at a price would be (a limit or a stop,
   * order-book.ts `orderForLevel`), or null with no live price. Missing where
   * orders can't be placed (analysis mode, backtests).
   */
  orderAt?: (side: "buy" | "sell", price: number) => "limit" | "stop" | null;
  /** Gets that order ready in the order panel. Never sends it: you check it and place it. */
  onOrder?: (side: "buy" | "sell", price: number) => void;
}) {
  const [y, setY] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ y: number; price: number } | null>(null);
  const holding = useRef(false);
  useEffect(() => {
    const el = box.current;
    const { candles } = apis.get();
    if (!el || !candles) return;
    const move = (e: PointerEvent) => {
      if (holding.current || e.buttons) return;
      const r = el.getBoundingClientRect();
      const yy = e.clientY - r.top;
      const axis = apis.get().chart?.timeScale().height() ?? 28;
      const inPane = yy > 4 && yy < r.height - axis - 4;
      setY(inPane && candles.coordinateToPrice(yy) !== null ? yy : null);
    };
    const leave = () => !holding.current && setY(null);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [box, apis, apis.gen]);
  useEffect(() => {
    if (!menu) return;
    const close = () => {
      holding.current = false;
      setMenu(null);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, [menu]);

  const right = (apis.get().chart?.axisWidth() ?? 60) + 4;
  const at = menu?.y ?? y;
  if (at === null) return null;
  return (
    <>
      <button
        type="button"
        onPointerEnter={() => (holding.current = true)}
        onPointerLeave={() => (holding.current = !!menu)}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          const raw = apis.get().candles?.coordinateToPrice(at);
          if (raw === null || raw === undefined) return;
          // The market's own decimals: 46,901.62, not 46901.61920909416.
          const price = Number(raw.toFixed(priceDecimals(raw)));
          holding.current = true;
          setMenu({ y: at, price });
        }}
        aria-label="Add an alert, an order or a line at this price"
        title="Add an alert, get an order ready, or draw a horizontal line at this price"
        className="border-border bg-surface text-muted hover:text-foreground hover:border-foreground/40 absolute z-[8] grid size-[18px] -translate-y-1/2 place-items-center rounded-full border shadow-sm"
        style={{ top: at, right }}
      >
        <Plus className="size-3" />
      </button>
      {menu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="border-border bg-surface absolute z-[9] w-56 rounded-lg border p-1 text-[12.5px] shadow-xl"
          style={{ top: menu.y + 12, right }}
        >
          <p className="text-muted tabular px-2 py-1 text-[11px]">At {format(menu.price)}</p>
          {onAlert && (
            <button
              type="button"
              onClick={() => {
                onAlert(menu.price);
                holding.current = false;
                setMenu(null);
              }}
              className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left"
            >
              <BellPlus className="size-4" /> Add an alert here
            </button>
          )}
          {onOrder &&
            orderAt &&
            (["buy", "sell"] as const).map((side) => {
              const kind = orderAt(side, menu.price);
              if (!kind) return null;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => {
                    onOrder(side, menu.price);
                    holding.current = false;
                    setMenu(null);
                  }}
                  title="Fills the order panel. Nothing is sent until you check it and press Place."
                  className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left"
                >
                  {/* Words only, no icon (the founder's rule for new features); the gap keeps the rows lined up. */}
                  <span aria-hidden className="size-4 shrink-0" />
                  {side === "buy" ? "Buy" : "Sell"} {kind} here
                </button>
              );
            })}
          <button
            type="button"
            onClick={() => {
              onLine(menu.price);
              holding.current = false;
              setMenu(null);
            }}
            className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left"
          >
            <Minus className="size-4" /> Horizontal line here
          </button>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Demonstration cursor: every click shows as a ring, for teaching
// ---------------------------------------------------------------------------

/** How long a click ring takes to fade (matches the `click-ring` keyframes in globals.css). */
const RING_MS = 650;

/** Rings where you click, while the Demonstration cursor is on. */
export function DemoClicks({ box }: { box: React.RefObject<HTMLDivElement | null> }) {
  const [rings, setRings] = useState<{ id: number; x: number; y: number }[]>([]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let next = 0;
    const down = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const ring = { id: next++, x: e.clientX - r.left, y: e.clientY - r.top };
      setRings((all) => [...all, ring]);
      window.setTimeout(() => setRings((all) => all.filter((x) => x.id !== ring.id)), RING_MS);
    };
    // Capture: the chart and the drawing layer handle the click as usual.
    el.addEventListener("pointerdown", down, { capture: true });
    return () => el.removeEventListener("pointerdown", down, { capture: true });
  }, [box]);
  return (
    <>
      {rings.map((r) => (
        <span
          key={r.id}
          aria-hidden
          className="border-brand pointer-events-none absolute z-[9] size-10 rounded-full border-2"
          style={{
            left: r.x - 20,
            top: r.y - 20,
            animation: `click-ring ${RING_MS}ms ease-out forwards`,
          }}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Values on long press: hold still on a candle to read its numbers
// ---------------------------------------------------------------------------

/** Hold this long without moving for the values to show. */
const LONG_PRESS_MS = 450;
/** Moving more than this (px) means you're dragging the chart, not holding. */
const LONG_PRESS_SLOP = 5;

export function LongPressValues({
  apis,
  box,
  format,
}: {
  apis: Apis;
  box: React.RefObject<HTMLDivElement | null>;
  format: (price: number) => string;
}) {
  const [shown, setShown] = useState<{
    x: number;
    y: number;
    candle: { time: number; open: number; high: number; low: number; close: number };
  } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    let start: { x: number; y: number } | null = null;
    const cancel = () => {
      window.clearTimeout(timer);
      start = null;
      setShown(null);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      start = { x, y };
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const { chart, candles } = apis.get();
        const logical = chart?.timeScale().coordinateToLogical(x);
        const data = candles?.data() ?? [];
        if (logical === null || logical === undefined || !data.length) return;
        const candle = data[Math.max(0, Math.min(data.length - 1, Math.round(logical)))];
        setShown({ x, y, candle });
      }, LONG_PRESS_MS);
    };
    const move = (e: PointerEvent) => {
      if (!start) return;
      const r = el.getBoundingClientRect();
      const moved = Math.hypot(e.clientX - r.left - start.x, e.clientY - r.top - start.y);
      if (moved > LONG_PRESS_SLOP) cancel();
    };
    el.addEventListener("pointerdown", down, { capture: true });
    el.addEventListener("pointermove", move);
    window.addEventListener("pointerup", cancel);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("pointerdown", down, { capture: true });
      el.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", cancel);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [box, apis, apis.gen]);

  if (!shown) return null;
  const { candle: c } = shown;
  const change = c.close - c.open;
  const row = (label: string, value: string, tone?: string) => (
    <div className="flex justify-between gap-4">
      <span className="text-muted">{label}</span>
      <span className={cn("tabular font-medium", tone)}>{value}</span>
    </div>
  );
  return (
    <div
      role="status"
      className="border-border bg-surface pointer-events-none absolute z-[9] w-44 rounded-lg border p-2.5 text-[11.5px] shadow-lg"
      style={{ left: shown.x + 14, top: Math.max(8, shown.y - 70) }}
    >
      <p className="mb-1.5 font-semibold">
        {new Date(c.time * 1000).toLocaleString(undefined, {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </p>
      {row("Open", format(c.open))}
      {row("High", format(c.high))}
      {row("Low", format(c.low))}
      {row("Close", format(c.close))}
      {row(
        "Change",
        `${change >= 0 ? "+" : "−"}${format(Math.abs(change))} (${((change / c.open) * 100).toFixed(2)}%)`,
      )}
    </div>
  );
}
