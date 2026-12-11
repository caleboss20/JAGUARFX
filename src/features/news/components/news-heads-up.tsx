"use client";
/**
 * On the Trade screen: a heads-up when a big report for this market is due in
 * the next 30 minutes (or came out in the last 5), because prices can jump and
 * stop losses can fill at a worse price. Advice, never a block: the trader
 * decides. Can be switched off in Settings.
 */
import { NEWS_LOCK_MIN_PREF, NEWS_LOCK_PREF, newsLockEvent, newsLockMessage } from "../news-lock";
import { ArrowRight, Lock, Megaphone } from "lucide-react";
import Link from "next/link";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { CurrencyFlag } from "@/features/market/components/flag";
import { bigEventsSoon, countdown, currenciesFor } from "../calendar";
import { useCalendar } from "../use-news";

export const NEWS_HEADS_UP_PREF = "jaguar-news-heads-up";

export function NewsHeadsUp({ symbol }: { symbol: string }) {
  const [on] = useLocalPref<boolean>(NEWS_HEADS_UP_PREF, true);
  const [lockMode] = useLocalPref<string>(NEWS_LOCK_PREF, "warn");
  const [lockMin] = useLocalPref<number>(NEWS_LOCK_MIN_PREF, 10);
  const now = useNow();
  const { data } = useCalendar();
  if (!now) return null;
  // Your news lock is on and big news is close: say so plainly, with when it lifts.
  const locking = lockMode === "lock" ? newsLockEvent(data, now, symbol, lockMin) : undefined;
  if (locking)
    return (
      <div className="border-border bg-foreground/[0.04] rounded-lg border p-3 text-[11px] leading-relaxed">
        <p className="flex items-center gap-1.5 font-semibold">
          <Lock className="size-4 shrink-0" /> New orders locked for the news
        </p>
        <p className="mt-1">{newsLockMessage(locking, lockMin)}</p>
      </div>
    );
  if (!on) return null;
  const soon = bigEventsSoon(data, now, currenciesFor(symbol), 30 * 60_000);
  if (!soon.length) return null;
  const e = soon[0];
  const out = e.at <= now;
  return (
    <div className="border-brand/35 bg-brand/[0.08] rounded-lg border p-3 text-[11px] leading-relaxed">
      <p className="flex items-center gap-1.5 font-semibold">
        <Megaphone className="text-brand-ink size-4 shrink-0" />
        Big news {out ? "just came out" : countdown(e.at, now)}
      </p>
      <p className="mt-1">
        <CurrencyFlag currency={e.currency} className="inline-block size-4 align-[-3px]" />{" "}
        <b>{e.title}</b>
        {soon.length > 1 && ` and ${soon.length - 1} more`}. Prices can jump suddenly, and stop
        losses can fill at a worse price. Many traders wait until it&apos;s out and things calm
        down.
      </p>
      <Link
        href="/news"
        className="text-brand-ink group mt-1 inline-flex items-center gap-1 font-semibold hover:underline"
      >
        What is this report?
        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}
