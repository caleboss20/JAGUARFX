"use client";
/**
 * Watches live prices for your price alerts on EVERY page of the app (it sits
 * in the platform layout), and rings when one is reached:
 *   - the alert sound and a desktop notification (per the bell's settings),
 *   - a card top-right with "Trade now", which opens that market.
 *
 * It only listens to prices while at least one alert is waiting.
 */
import { ArrowRight, BellRing, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getLiveTick, onLiveTicks } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import { formatQuote } from "@/lib/format";
import { alertForPrice } from "../alerts";
import { ringDueAlerts, usePriceAlerts, type PriceAlert } from "../price-alerts";

/** Cards stay until closed, or this long (an alert matters more than a fill toast). */
const SHOW_MS = 60_000;

export const alertHref = (symbol: string) => `/trade?symbol=${encodeURIComponent(symbol)}`;

export function alertTitle(a: PriceAlert) {
  const name = marketInfo(a.symbol)?.displayName ?? a.symbol;
  return `${name} ${a.direction === "above" ? "rose to" : "fell to"} ${formatQuote(a.price)}`;
}

export function PriceAlertWatcher() {
  const alerts = usePriceAlerts();
  const waiting = alerts.some((a) => !a.triggeredAt);
  const [cards, setCards] = useState<PriceAlert[]>([]);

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
        setTimeout(() => setCards((c) => c.filter((x) => x.id !== a.id)), SHOW_MS);
      }
      setCards((c) => [...c, ...rang].slice(-4));
    });
  }, [waiting]);

  if (!cards.length) return null;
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
              <p className="text-muted text-[11px] font-medium">Price alert</p>
              <p className="text-[13px] font-semibold">{alertTitle(a)}</p>
              {a.note && <p className="text-muted mt-0.5 text-xs break-words">{a.note}</p>}
            </div>
            <button
              type="button"
              onClick={() => setCards((c) => c.filter((x) => x.id !== a.id))}
              aria-label="Close"
              className="text-muted hover:text-foreground -mt-0.5 -mr-0.5 grid size-6 place-items-center rounded"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <Link
            href={alertHref(a.symbol)}
            onClick={() => setCards((c) => c.filter((x) => x.id !== a.id))}
            className="bg-brand text-brand-foreground mt-2.5 flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-semibold hover:opacity-90"
          >
            Trade now <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ))}
    </div>
  );
}
