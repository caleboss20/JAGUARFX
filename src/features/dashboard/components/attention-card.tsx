"use client";

/**
 * "Needs your attention": a short to-do list, each item with one button to
 * fix it. The 3 most urgent show; the rest open with "Show more".
 */
const SHOW = 3;
import Link from "next/link";
import { useState } from "react";
import { ChevronDown, CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AttentionItem } from "../insights";

export function AttentionCard({ items }: { items: AttentionItem[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOW);
  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        Needs your attention
        {items.length > 0 && (
          <span className="bg-brand rounded-full px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
            {items.length}
          </span>
        )}
      </h2>
      {items.length === 0 ? (
        <div className="flex flex-1 items-start gap-2.5 py-4 text-sm">
          <CircleCheck className="text-brand-ink mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-medium">All clear.</span>{" "}
            <span className="text-muted">Trades reviewed, limits fine, plan set.</span>
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map((i) => {
            const Icon = i.tone === "warn" ? CircleAlert : Info;
            return (
              <li
                key={i.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl p-2.5 text-sm",
                  i.tone === "warn" ? "bg-loss/[0.07]" : "bg-foreground/[0.04]",
                )}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    i.tone === "warn" ? "text-loss" : "text-brand-ink",
                  )}
                  aria-hidden
                />
                <p className="min-w-0 flex-1 leading-snug">{i.text}</p>
                <Link
                  href={i.href}
                  className="border-border bg-surface hover:bg-foreground/[0.04] shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
                >
                  {i.action}
                </Link>
              </li>
            );
          })}
          {items.length > SHOW && (
            <li>
              <button
                type="button"
                onClick={() => setAll(!all)}
                aria-expanded={all}
                className="text-muted hover:text-foreground flex items-center gap-1 px-1 pt-1 text-xs font-medium"
              >
                {all ? "Show less" : `Show ${items.length - SHOW} more`}
                <ChevronDown
                  className={cn("size-3.5 transition-transform", all && "rotate-180")}
                  aria-hidden
                />
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
