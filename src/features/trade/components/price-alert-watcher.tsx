"use client";
/**
 * Watches for your price alerts and indicator alerts on EVERY page of the app
 * (it sits in the platform layout), and rings when one is reached:
 *   - the alert sound and a desktop notification (per the bell's settings),
 *   - a card top-right that opens that market.
 *
 * It only listens to prices while at least one price alert is waiting;
 * indicator alerts are checked as candles close (use-indicator-alerts.ts).
 */
import { ArrowRight, BellRing, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getLiveTick, onLiveTicks } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import { formatQuote } from "@/lib/format";
import { alertForPrice, soundBlocked, stopAlarm, unlockSoundOnFirstTouch } from "../alerts";
import { useIndicatorRings } from "@/features/indicator-alerts/use-indicator-alerts";
import { ringDueAlerts, usePriceAlerts, type PriceAlert } from "../price-alerts";

/** Cards stay until closed, or this long (an alert matters more than a fill toast). */
const SHOW_MS = 60_000;

/** One pop-up: a price alert or an indicator alert, in the words it shows. */
type Card = { id: string; kind: string; title: string; note?: string; href: string };

export const alertHref = (symbol: string) => `/trade?symbol=${encodeURIComponent(symbol)}`;

export function alertTitle(a: PriceAlert) {
  const name = marketInfo(a.symbol)?.displayName ?? a.symbol;
  return `${name} ${a.direction === "above" ? "rose to" : "fell to"} ${formatQuote(a.price)}`;
}

export function PriceAlertWatcher() {
  const alerts = usePriceAlerts();
  const waiting = alerts.some((a) => !a.triggeredAt);
  const [cards, setCards] = useState<Card[]>([]);
  // Browsers mute pages until you click them once: say so while alerts wait.
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    unlockSoundOnFirstTouch();
    const check = () => setMuted(soundBlocked());
    const id = window.setTimeout(check, 1500);
    window.addEventListener("pointerdown", () => window.setTimeout(check, 50), true);
    window.addEventListener("keydown", () => window.setTimeout(check, 50), true);
    return () => window.clearTimeout(id);
  }, []);
  const close = useCallback((id: string) => {
    stopAlarm(id);
    setCards((c) => c.filter((x) => x.id !== id));
  }, []);

  const show = useCallback(
    (fresh: Card[]) => {
      for (const c of fresh) window.setTimeout(() => close(c.id), SHOW_MS);
      setCards((c) => [...c, ...fresh].slice(-4));
    },
    [close],
  );

  useIndicatorRings(({ alert, title, body }) => {
    const href = alertHref(alert.symbol);
    alertForPrice(title, body, alert.id, href);
    show([{ id: alert.id, kind: "Indicator alert", title, note: body, href }]);
  });

  useEffect(() => {
    if (!waiting) return;
    return onLiveTicks(() => {
      const rang = ringDueAlerts((s) => getLiveTick(s)?.price);
      if (!rang.length) return;
      for (const a of rang) {
        alertForPrice(
          alertTitle(a),
          a.note ? `Your note: ${a.note}` : "Your price alert was reached.",
          a.id,
          alertHref(a.symbol),
        );
      }
      show(
        rang.map((a) => ({
          id: a.id,
          kind: "Price alert",
          title: alertTitle(a),
          note: a.note,
          href: alertHref(a.symbol),
        })),
      );
    });
  }, [waiting, show]);

  if (!cards.length)
    return waiting && muted ? (
      <div
        role="status"
        className="border-border bg-surface text-muted fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px]"
      >
        <Volume2 className="text-brand-ink size-3.5" />
        Your price alerts are on. Click anywhere once so they can make a sound.
      </div>
    ) : null;
  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed top-4 right-4 z-[60] flex w-80 flex-col gap-2"
    >
      {cards.map((a) => (
        <div
          key={a.id}
          role="alert"
          className="border-border bg-surface animate-fade-up pointer-events-auto rounded-lg border p-3 shadow-lg"
        >
          <div className="flex items-start gap-2.5">
            <span className="bg-brand grid size-7 shrink-0 place-items-center rounded-full">
              <BellRing className="size-3.5 text-white" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-muted text-[11px] font-medium">{a.kind}</p>
              <p className="text-[13px] font-semibold">{a.title}</p>
              {a.note && <p className="text-muted mt-0.5 text-xs break-words">{a.note}</p>}
            </div>
            <button
              type="button"
              onClick={() => close(a.id)}
              aria-label="Close"
              className="text-muted hover:text-foreground -mt-0.5 -mr-0.5 grid size-6 place-items-center rounded"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <Link
            href={a.href}
            onClick={() => close(a.id)}
            className="bg-brand text-brand-foreground mt-2.5 flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-semibold hover:opacity-90"
          >
            Open the chart <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ))}
    </div>
  );
}
