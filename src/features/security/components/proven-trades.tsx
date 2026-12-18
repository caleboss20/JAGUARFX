"use client";
/**
 * "Checked as you trade" (Settings, above Check my record): how many of this
 * account's trades Jaguar's server saw happen and checked (trade-checks.ts).
 *
 * Reads the server's own record, which only you can see and nobody can write
 * from the app (row-level security on trade_checks). Shows nothing for a
 * guest, or when the record can't be read.
 */
import { useEffect, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import { keyFor, useAccounts, usePaperAccount } from "@/features/trade/paper-engine";
import { supabase } from "@/lib/supabase";
import { summarizeChecks, type RecordSummary, type TradeCheck } from "../trade-checks";

/** Newest trades read: more than the engine keeps (trade-referee.ts MAX_KEPT_TRADES). */
const MAX_READ = 1000;

const LINES: { key: keyof RecordSummary; words: string }[] = [
  { key: "late", words: "real prices, but the server didn't see them as they happened" },
  { key: "unchecked", words: "couldn't be checked (no prices kept for that minute)" },
  { key: "checking", words: "still being checked" },
  { key: "wrong", words: "don't match the server's record or real prices" },
  { key: "gone", words: "seen by the server, but no longer in this account (after a reset, say)" },
];

export function ProvenTrades() {
  const userId = useAccount()?.id;
  const { active } = useAccounts();
  const { closed, positions } = usePaperAccount();
  const [saved, setSaved] = useState<{ account: string; checks: TradeCheck[] } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      const { data, error } = (await supabase()
        ?.from("trade_checks")
        .select(
          "trade_id,symbol,side,entry,size,opened_at,open_seen_at,exit,pnl,closed_at,close_seen_at,prices,result,note",
        )
        .eq("account_key", keyFor(active))
        .order("created_at", { ascending: false })
        .limit(MAX_READ)) ?? { data: null, error: null };
      if (live && !error && data) setSaved({ account: active, checks: data as TradeCheck[] });
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [userId, active]);

  if (!saved || saved.account !== active) return null;
  const sum = summarizeChecks(
    saved.checks,
    closed,
    positions.map((p) => p.id),
  );
  const shown = LINES.filter((l) => sum[l.key] > 0);
  return (
    <div className="border-border border-b py-2.5 text-[12.5px] leading-relaxed">
      <p className="text-foreground font-semibold">Checked as you trade</p>
      <p className="text-muted">
        Each minute, Jaguar&apos;s server writes down the trades it sees open and close, then checks
        them against real prices. A proven trade can&apos;t be added or changed afterwards.
      </p>
      <p className="text-foreground tabular mt-1 font-medium">
        {sum.proven} proven {sum.proven === 1 ? "trade" : "trades"}
      </p>
      {shown.map((l) => (
        <p key={l.key} className="text-muted tabular">
          {sum[l.key]} {l.words}
        </p>
      ))}
    </div>
  );
}
