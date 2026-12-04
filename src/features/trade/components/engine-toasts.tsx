"use client";
/**
 * Small notifications for paper-engine events (fills, stops, targets, cancels).
 * Bottom-right of the CHART (like TradingView), clear of the order panel and
 * the top bar; auto-dismiss after 4s; announced to screen readers.
 */
import { ArrowRight, CheckCircle2, CircleAlert, Info } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { alertFor } from "../alerts";
import { onEngineEvent, type EngineEvent } from "../paper-engine";

export function EngineToasts({ orderPanelOpen }: { orderPanelOpen: boolean }) {
  const [toasts, setToasts] = useState<EngineEvent[]>([]);

  useEffect(
    () =>
      onEngineEvent((e) => {
        alertFor(e); // sound + desktop notification, per the user's alert settings
        setToasts((t) => [...t.slice(-3), e]);
        // Toasts with a link stay longer, so there is time to click it.
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== e.id)), e.link ? 8000 : 4000);
      }),
    [],
  );

  return (
    <div
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed bottom-16 z-50 flex w-80 flex-col-reverse gap-2",
        orderPanelOpen ? "right-[346px]" : "right-4", // order panel is 330px wide
      )}
    >
      {toasts.map((t) => {
        const Icon = t.tone === "profit" ? CheckCircle2 : t.tone === "loss" ? CircleAlert : Info;
        return (
          <div
            key={t.id}
            className="border-border bg-surface animate-fade-up pointer-events-auto flex gap-3 rounded-lg border p-3 shadow-lg"
          >
            <Icon
              className={cn(
                "mt-0.5 size-4 shrink-0",
                t.tone === "profit"
                  ? "text-profit"
                  : t.tone === "loss"
                    ? "text-loss"
                    : "text-muted",
              )}
            />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">{t.title}</p>
              <p className="text-muted tabular line-clamp-2 text-xs">{t.detail}</p>
              {t.link && (
                <Link
                  href={t.link.href}
                  className="text-brand-ink group mt-1 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                >
                  {t.link.label}{" "}
                  <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
