"use client";
/**
 * On the Trade screen: a heads-up when a big report for this market is due in
 * the next 30 minutes (or came out in the last 5), because prices can jump and
 * stop losses can fill at a worse price, and how much wider the spread gets
 * (news-spread.ts); also the daily rollover. Advice, never a block: the trader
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
import {
  NEWS_AFTER_MS,
  NEWS_BEFORE_MS,
  newsFactor,
  spreadWidening,
} from "@/features/trade/news-spread";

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
  const wide = spreadWidening(symbol, now, data);
  // The daily rollover: no news, but the spread is wider for a few minutes.
  if (wide.factor > 1 && !("event" in wide))
    return (
      <div className="border-brand/35 bg-brand/[0.08] rounded-lg border p-3 text-[11px] leading-relaxed">
        <p className="font-semibold">Rollover: spreads about {wide.factor}× wider</p>
        <p className="mt-1">
          Around 5pm New York the banks settle the day and spreads widen for a few minutes, at every
          broker. Better to wait a few minutes before opening a trade.
        </p>
      </div>
    );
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
        {soon.length > 1 && ` and ${soon.length - 1} more`}.{" "}
        {wide.factor > 1 ? (
          <b>The spread is about {wide.factor}× wider right now.</b>
        ) : (
          <>
            From {NEWS_BEFORE_MS / 60_000} minutes before to {NEWS_AFTER_MS / 60_000} minutes after,
            the spread is about {newsFactor(symbol)}× wider, like at a real broker.
          </>
        )}{" "}
        Prices can jump in seconds and a tight stop can be hit by the spread alone. Best not to open
        new trades until it&apos;s out and prices calm down.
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
