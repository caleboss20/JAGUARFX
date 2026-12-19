"use client";
/**
 * Numbered pins over a chart, each on one candle and price, with its words beside it while it
 * is open. Also where a new pin is placed: the next click picks the candle, and dragging still
 * moves the chart. Nothing shows without pins, so other charts stay clean.
 */
import { X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Candle } from "@/features/charting/chart-api";
import { candleOf, clearestBox, snapToCandle, type Spot } from "@/features/charting/chart-pins";
import type { PinLook } from "@/features/charting/pin-look";
import { priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Apis } from "./chart-extras";
import { PinDrawing, tipStyle } from "./pin-shape";

export type ChartPin = Spot & {
  id: string;
  number: number;
  /** Shown beside the pin while it is open. */
  words: string;
  look: PinLook;
};
export type PinBoard = {
  pins: ChartPin[];
  /** The open one. */
  openId: string | null;
  /** null when it is closed. */
  onOpen: (id: string | null) => void;
  /** Brings this spot into view, once for each new key. */
  goTo?: Spot & { key: string };
  /** A new pin is being placed. */
  isPlacing: boolean;
  /** How that one looks. */
  newLook: PinLook;
  /** The spot, or null when they changed their mind. */
  onPlace: (spot: Spot | null) => void;
};

/** A press that moved further than this was a drag of the chart, not a click (px). */
const CLICK_MOVES = 5;
/** A click this near to a candle's high, low, open or close lands exactly on it (px). */
const SNAP = 8;
/** Candles on each side when the chart moves to a pin. */
const ROOM = 45;
const CARD_WIDTH = 248;
/** Above or below its pin, the card leaves the pin itself free (px). */
const PIN_ROOM = 56;
/** One hidden pin is as bad as this many hidden candles. */
const PIN_COUNTS_AS = 8;

/** A pin near a candle's low hangs under it, so it never covers the candle it is about. */
const hangsBelow = ({ high, low }: Candle, price: number) => price < (high + low) / 2;

/** Between the pin and its card, and between the card and the chart's edge (px). */
const CARD_GAP = 28;
const EDGE = 8;

export function PinLayer({
  board,
  apis,
  box,
  barMs,
}: {
  board: PinBoard;
  apis: Apis;
  box: RefObject<HTMLDivElement | null>;
  /** The length of a candle; 0 for months. */
  barMs: number;
}) {
  const { pins, openId, onOpen, goTo, isPlacing, newLook, onPlace } = board;
  const layer = useRef<HTMLDivElement>(null);
  const went = useRef<string | null>(null);
  const open = pins.find((p) => p.id === openId);

  // ---- Every frame: each pin on its candle. Straight on the page, so React stays out of it ----
  const spots = JSON.stringify(pins.map(({ id, at, price }) => ({ id, at, price })));
  const goal = goTo ? JSON.stringify(goTo) : null;
  useEffect(() => {
    const el = layer.current;
    const list = JSON.parse(spots) as (Spot & { id: string })[];
    const target = goal === null ? null : (JSON.parse(goal) as NonNullable<PinBoard["goTo"]>);
    const { chart, candles } = apis.get();
    if (!el || !list.length || !chart || !candles) return;
    /** The candle of each pin, and its side of it; looked up again only when the candles change. */
    let places: ({ i: number; isBelow: boolean } | null)[] | null = null;
    let data: Candle[] = [];
    const forget = () => {
      places = null;
    };
    candles.subscribeDataChanged(forget);

    const lookUp = () => {
      data = candles.data();
      const i = target && went.current !== target.key ? candleOf(data, target.at, barMs) : null;
      if (target && i !== null) {
        went.current = target.key;
        const view = chart.timeScale().getVisibleLogicalRange();
        // Already easy to see: the chart doesn't jump for nothing.
        if (!view || i < view.from + 2 || i > view.to - 2)
          chart.timeScale().setVisibleLogicalRange({ from: i - ROOM, to: i + ROOM });
      }
      return list.map((p) => {
        const on = candleOf(data, p.at, barMs);
        return on === null ? null : { i: on, isBelow: hangsBelow(data[on], p.price) };
      });
    };
    let cardAt: number | undefined;
    /** The candles on screen, as the card sees them. */
    const columns = () => {
      const ts = chart.timeScale();
      const view = ts.getVisibleLogicalRange();
      if (!view) return [];
      const from = Math.max(0, Math.floor(view.from));
      return data.slice(from, Math.ceil(view.to) + 1).flatMap((c, n) => {
        const x = ts.logicalToCoordinate(from + n);
        const [top, bottom] = [candles.priceToCoordinate(c.high), candles.priceToCoordinate(c.low)];
        return x === null || top === null || bottom === null ? [] : [{ x, top, bottom }];
      });
    };
    /** The other pins, each counting as many candles: covering one hides a whole note. */
    const otherPins = (card: HTMLElement) =>
      list.flatMap((p, n) => {
        const on = places?.[n];
        const x = on && chart.timeScale().logicalToCoordinate(on.i);
        const y = candles.priceToCoordinate(p.price);
        if (!on || typeof x !== "number" || y === null || p.id === card.dataset.pin) return [];
        const [top, bottom] = on.isBelow ? [y, y + PIN_ROOM] : [y - PIN_ROOM, y];
        return Array.from({ length: PIN_COUNTS_AS }, () => ({ x, top, bottom }));
      });
    /** Puts a pin or its card at its spot, or hides it when that is off the chart. */
    const put = (part: HTMLElement, x: number | null, y: number | null) => {
      const width = el.clientWidth - chart.axisWidth();
      const height = el.clientHeight - chart.timeScale().height();
      const isIn = x !== null && y !== null && x >= 0 && x <= width && y >= 0 && y <= height;
      part.style.visibility = isIn ? "visible" : "hidden";
      if (!isIn) return;
      if (part.dataset.card === undefined) {
        part.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        return;
      }
      // Around the pin, inside the chart, and over as few candles as possible.
      const card = { width: CARD_WIDTH, height: part.offsetHeight };
      const places = [x + CARD_GAP, x - CARD_GAP - card.width].flatMap((left) =>
        [y - PIN_ROOM - card.height, y + PIN_ROOM, y - card.height / 2].map((top) => ({
          ...card,
          left: Math.max(EDGE, Math.min(left, width - card.width - EDGE)),
          top: Math.max(EDGE, Math.min(top, height - card.height - EDGE)),
        })),
      );
      cardAt = clearestBox(places, [...columns(), ...otherPins(part)], cardAt);
      const { left, top } = places[cardAt];
      part.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    };
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      places ??= lookUp();
      list.forEach((p, n) => {
        const on = places?.[n] ?? null;
        const x = on && chart.timeScale().logicalToCoordinate(on.i);
        const y = candles.priceToCoordinate(p.price);
        for (const part of el.querySelectorAll<HTMLElement>(`[data-pin="${CSS.escape(p.id)}"]`)) {
          part.toggleAttribute("data-below", !!on?.isBelow);
          put(part, x, y);
        }
      });
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      candles.unsubscribeDataChanged(forget);
    };
  }, [spots, goal, barMs, apis]);

  // ---- Esc closes the open one, or stops placing ----
  const stop = useRef(() => {});
  useEffect(() => {
    stop.current = () => (isPlacing ? onPlace(null) : onOpen(null));
  });
  const isListening = isPlacing || !!open;
  useEffect(() => {
    if (!isListening) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stop.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isListening]);

  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 z-[7] overflow-hidden">
      {pins.map((p) => (
        <button
          key={p.id}
          type="button"
          data-pin={p.id}
          onClick={() => onOpen(p.id === openId ? null : p.id)}
          aria-expanded={p.id === openId}
          aria-label={`Pin ${p.number}: ${p.words}`}
          className={cn(
            "group/pin invisible absolute top-0 left-0",
            // While placing, every click belongs to the chart.
            !isPlacing && "pointer-events-auto",
          )}
        >
          <PinMark look={p.look} number={p.number} isOpen={p.id === openId} />
        </button>
      ))}
      {open && !isPlacing && (
        <div
          data-pin={open.id}
          data-card
          style={{ width: CARD_WIDTH }}
          className="border-border bg-surface pointer-events-auto invisible absolute top-0 left-0 max-h-56 overflow-y-auto rounded-xl border p-3.5 pr-9"
        >
          {/* Plain text always: it was typed by somebody else. */}
          <p dir="auto" className="text-[13px] leading-relaxed break-words whitespace-pre-wrap">
            {open.words}
          </p>
          <button
            type="button"
            onClick={() => onOpen(null)}
            aria-label="Close"
            className="text-muted hover:text-foreground absolute top-2 right-2 grid size-6 place-items-center rounded-md"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      {isPlacing && (
        <Placing apis={apis} box={box} number={pins.length + 1} look={newLook} onPlace={onPlace} />
      )}
    </div>
  );
}

/** The next click on the chart picks the spot. A pin follows the mouse to show where it lands. */
function Placing({
  apis,
  box,
  number,
  look,
  onPlace,
}: {
  apis: Apis;
  box: RefObject<HTMLDivElement | null>;
  number: number;
  look: PinLook;
  onPlace: PinBoard["onPlace"];
}) {
  const [ghost, setGhost] = useState<{ x: number; y: number; isBelow: boolean } | null>(null);
  const place = useRef(onPlace);
  useEffect(() => {
    place.current = onPlace;
  });
  useEffect(() => {
    const el = box.current;
    const { chart, candles } = apis.get();
    if (!el || !chart || !candles) return;
    /** The candle and price under the mouse, and where that is on screen. */
    const under = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const [x, y] = [e.clientX - r.left, e.clientY - r.top];
      const ts = chart.timeScale();
      if (x < 0 || x > r.width - chart.axisWidth() || y < 0 || y > r.height - ts.height())
        return null;
      const time = ts.coordinateToTime(x);
      const price = candles.coordinateToPrice(y);
      const data = candles.data();
      const i = time === null ? -1 : data.findIndex((c) => c.time === time);
      if (i < 0 || price === null) return null;
      const near = Math.abs((candles.coordinateToPrice(y + SNAP) ?? price) - price);
      const snapped = snapToCandle(data[i], price, near);
      const rounded = Number(snapped.toFixed(priceDecimals(snapped)));
      const [px, py] = [ts.logicalToCoordinate(i), candles.priceToCoordinate(rounded)];
      return rounded > 0 && px !== null && py !== null
        ? {
            x: px,
            y: py,
            isBelow: hangsBelow(data[i], rounded),
            spot: { at: data[i].time * 1000, price: rounded },
          }
        : null;
    };
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      from = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    };
    const move = (e: PointerEvent) => setGhost(under(e));
    const up = (e: PointerEvent) => {
      const moved = from ? Math.hypot(e.clientX - from.x, e.clientY - from.y) : Infinity;
      from = null;
      const found = moved <= CLICK_MOVES ? under(e) : null;
      if (found) place.current(found.spot);
    };
    const leave = () => setGhost(null);
    // Before the chart's own listeners, which may keep the event to themselves.
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointermove", move, true);
    el.addEventListener("pointerup", up, true);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointermove", move, true);
      el.removeEventListener("pointerup", up, true);
      el.removeEventListener("pointerleave", leave);
    };
  }, [apis, box]);
  return (
    <>
      {ghost && (
        <span
          data-below={ghost.isBelow || undefined}
          className="group/pin absolute top-0 left-0 opacity-80"
          style={{ transform: `translate(${Math.round(ghost.x)}px, ${Math.round(ghost.y)}px)` }}
        >
          <PinMark look={look} number={number} isOpen={false} />
        </span>
      )}
      <p
        role="status"
        className="bg-foreground text-background pointer-events-auto absolute top-2 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-1.5 text-[12px] font-medium whitespace-nowrap"
      >
        Click the candle you mean
        <button
          type="button"
          onClick={() => onPlace(null)}
          className="font-semibold underline underline-offset-2"
        >
          Cancel
        </button>
      </p>
    </>
  );
}

/**
 * Both ways up, and only the right one shows: which side a pin is on changes with the candles,
 * straight on the page (`data-below`), without React.
 */
function PinMark({ look, number, isOpen }: { look: PinLook; number: number; isOpen: boolean }) {
  return (
    <>
      <span style={tipStyle(false)} className="block group-data-below/pin:hidden">
        <PinDrawing look={look} number={number} isOpen={isOpen} />
      </span>
      <span style={tipStyle(true)} className="hidden group-data-below/pin:block">
        <PinDrawing look={look} number={number} isOpen={isOpen} isBelow />
      </span>
    </>
  );
}
