"use client";
/**
 * Practice | Real trades: the switch at the top of the Journal and Reports.
 *
 *   Practice      your paper trading in Jaguar (Cub, Wild, Apex accounts)
 *   Real trades   history you imported from MetaTrader, cTrader or
 *                 TradingView: your real money, kept completely apart
 *
 * Under the hood each is an account; this just makes the two worlds obvious.
 * With nothing imported yet, "Real trades" explains itself and links to Import.
 */
import { FlaskConical, Landmark, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { switchAccount, useAccounts } from "@/features/trade/paper-engine";

const LAST_PRACTICE = "jaguar-last-practice-account";

export function TradeSourceTabs() {
  const { list, active } = useAccounts();
  const current = list.find((a) => a.id === active);
  const onReal = !!current?.imported;
  const practice = list.filter((a) => !a.imported);
  const real = list.filter((a) => a.imported);

  // Remember the practice account you were on, so "Practice" takes you back to it.
  useEffect(() => {
    if (current && !current.imported) {
      try {
        localStorage.setItem(LAST_PRACTICE, current.id);
      } catch {}
    }
  }, [current]);

  function goPractice() {
    if (!onReal) return;
    let id: string | null = null;
    try {
      id = localStorage.getItem(LAST_PRACTICE);
    } catch {}
    const target = practice.find((a) => a.id === id) ?? practice[0];
    if (target) switchAccount(target.id);
  }

  const tab = (on: boolean) =>
    cn(
      "flex h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-medium",
      on ? "bg-surface text-foreground" : "text-muted hover:text-foreground",
    );

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <div
        className="bg-foreground/[0.05] flex rounded-lg p-1"
        role="tablist"
        aria-label="Which trades"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!onReal}
          onClick={goPractice}
          className={tab(!onReal)}
        >
          <FlaskConical className="size-4" aria-hidden /> Practice
        </button>
        {real.length ? (
          <button
            type="button"
            role="tab"
            aria-selected={onReal}
            onClick={() => !onReal && switchAccount(real[real.length - 1].id)}
            className={tab(onReal)}
          >
            <Landmark className="size-4" aria-hidden /> Real trades
          </button>
        ) : (
          <Link href="/import" className={tab(false)}>
            <Landmark className="size-4" aria-hidden /> Real trades
          </Link>
        )}
      </div>

      {onReal && real.length > 1 && (
        <select
          value={active}
          onChange={(e) => switchAccount(e.target.value)}
          aria-label="Which imported account"
          className="border-border bg-surface h-9 rounded-md border px-2 text-[13px]"
        >
          {real.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}

      <p className="text-muted text-[12.5px]">
        {onReal
          ? `Your real trades from ${current?.imported?.source ?? "another platform"}. Kept apart from your practice.`
          : real.length
            ? `Your paper trading in Jaguar, on ${current?.name ?? "your account"}.`
            : "Your paper trading in Jaguar. Trade with real money elsewhere? "}
        {!onReal && !real.length && (
          <Link
            href="/import"
            className="text-brand-ink inline-flex items-center gap-1 font-medium underline underline-offset-2"
          >
            <Upload className="size-3" aria-hidden /> Bring those trades in
          </Link>
        )}
      </p>
    </div>
  );
}
