"use client";
/**
 * "Remember this setup" on a journal trade: Hunt saves the moment you entered
 * (your direction, the candles before it) and watches for it to happen again.
 */
import { Check, Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { intervalSpec } from "@/features/market/symbols";
import type { Drawing } from "@/features/trade/drawings-store";
import { rememberTrade } from "../hunt-store";

export function RememberTradeButton({
  trade,
}: {
  trade: {
    symbol: string;
    side: "buy" | "sell";
    openedAt: number;
    interval: string;
    drawings?: Drawing[];
  };
}) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  if (state === "done")
    return (
      <span className="ml-auto flex items-center gap-1.5 text-[12px]">
        <Check className="size-3.5" /> Saved to Hunt
        <Link
          href="/hunt"
          className="text-muted hover:text-foreground underline underline-offset-2"
        >
          Open Hunt
        </Link>
      </span>
    );
  return (
    <button
      type="button"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        try {
          setState((await rememberTrade(trade)) ? "done" : "fail");
        } catch {
          setState("fail");
        }
      }}
      title={`Hunt remembers your entry on the ${intervalSpec(trade.interval)?.label ?? trade.interval} chart and tells you when it happens again`}
      className="border-border hover:bg-foreground/5 ml-auto flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium disabled:opacity-60"
    >
      <Eye className="size-3.5" />
      {state === "busy"
        ? "Saving..."
        : state === "fail"
          ? "Couldn't load the candles. Try again"
          : "Remember this setup"}
    </button>
  );
}
