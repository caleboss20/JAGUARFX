"use client";
/**
 * The moment a trade closes in profit: a calm card that tells you what you
 * made, in your own currency (or dollars), and why it worked: your plan, your
 * target, how many times your risk you cashed out. Then the "How do you feel?"
 * question, so one card does both and you never get two pop-ups.
 *
 * Calm: no confetti. You can choose how it greets you ("Bro, you cashed out",
 * "Sis", "Boss", your name): it asks once, and Settings changes it.
 * Optional: "Show a card when I win" in Settings, or "Don't show this" here.
 */
import { ArrowRight, Check, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CURRENCIES } from "@/features/currency/currency";
import { useCurrencyPref, useLocalMoney } from "@/features/currency/use-local-money";
import { FEELING_CHECK_PREF } from "@/features/journal/components/feeling-check";
import { FEELINGS, updateReview, useCapture } from "@/features/journal/journal-store";
import { resultR, riskUsd } from "@/features/journal/trade-story";
import { marketInfo } from "@/features/market/symbols";
import { getPaperState, onEngineEvent, type ClosedTrade } from "../paper-engine";
import { useLocalPref } from "../use-local-pref";
import {
  callName,
  cashedOutTitle,
  cheerLine,
  GREETINGS,
  WIN_GREETING_PREF,
  WIN_NAME_PREF,
  type Greeting,
} from "../win-greeting";

export const WIN_CARD_PREF = "jaguar-win-card"; // also read in feeling-check.tsx

const usd = (n: number) =>
  `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Count up to the amount once (skipped when you've asked for less motion). */
function useCountUp(target: number, ms = 700) {
  const [value, setValue] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? target
      : 0,
  );
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      setValue(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

/** The one line that says why this trade worked. */
function whyItWorked(
  t: ClosedTrade,
  plan: { name: string; ticked: number; total: number } | undefined,
  away: boolean,
) {
  const lines: string[] = [];
  if (plan && plan.total > 0 && plan.ticked === plan.total)
    lines.push(`You ticked every box of "${plan.name}" before you entered. Your plan works.`);
  if (t.reason === "take-profit")
    lines.push(
      away
        ? "Your take profit closed it while you were away. You set the target and let it work."
        : "Your take profit closed it. You set a target and let the trade reach it.",
    );
  else if (t.reason === "stop-loss")
    lines.push("Your stop closed it in profit: you had moved it to lock in a gain.");
  else lines.push("You closed it yourself, in profit.");
  return lines;
}

function WinBody({ trade, onDone }: { trade: ClosedTrade; onDone: () => void }) {
  const local = useLocalMoney();
  const [currencyPref, setCurrencyPref] = useCurrencyPref();
  const capture = useCapture(trade.id);
  const [feelingOn] = useLocalPref<boolean>(FEELING_CHECK_PREF, true);
  const [, setWinOn] = useLocalPref<boolean>(WIN_CARD_PREF, true);
  const [greeting, setGreeting] = useLocalPref<Greeting>(WIN_GREETING_PREF, "unset");
  const [myName] = useLocalPref<string>(WIN_NAME_PREF, "");
  const who = callName(greeting, myName);
  const shown = useCountUp(trade.pnl);
  const r = resultR(trade);
  const risk = riskUsd(trade);
  const away = !!trade.closedWhileAway;
  const name = marketInfo(trade.symbol)?.displayName ?? trade.symbol;
  const balance = getPaperState().balance;

  // Without the feeling question, the card leaves on its own (not while you hover it).
  const hovered = useRef(false);
  useEffect(() => {
    if (feelingOn) return;
    const id = window.setInterval(() => {
      if (!hovered.current) onDone();
    }, 9000);
    return () => window.clearInterval(id);
  }, [feelingOn, onDone]);

  function pick(feeling: string) {
    updateReview(trade.id, { feelingOut: feeling });
    onDone();
  }

  return (
    <div
      role="dialog"
      aria-label="Trade closed in profit"
      onMouseEnter={() => (hovered.current = true)}
      onMouseLeave={() => (hovered.current = false)}
      className="border-border bg-surface animate-fade-up pointer-events-auto w-[380px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border motion-reduce:animate-none"
    >
      <div className="p-5 pb-4">
        <div className="flex items-center gap-2">
          <p className="text-muted flex-1 text-[12px] font-medium">
            {away ? "Closed in profit while you were away" : "Closed in profit"} · {name}
          </p>
          <button
            type="button"
            onClick={onDone}
            aria-label="Close"
            className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 shrink-0 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="text-muted mt-4 text-[12.5px]">{cashedOutTitle(who)}</p>
        <p className="text-profit tabular text-[34px] leading-tight font-semibold tracking-tight">
          {local ? local(shown) : usd(shown)}
        </p>
        <p className="text-muted tabular text-[12px]">
          {local ? `${usd(trade.pnl)} · ` : ""}balance now {usd(balance)}
        </p>
        {who && (
          <p className="mt-2 text-[13px] font-medium">
            {cheerLine(who, trade.id, { reason: trade.reason, r })}
          </p>
        )}
        {!local && currencyPref === "auto" && (
          // We couldn't tell your currency from this device: ask once.
          <label className="text-muted mt-3 flex items-center gap-2 text-[11.5px]">
            See it in your money too:
            <select
              value=""
              onChange={(e) => setCurrencyPref(e.target.value)}
              className="border-border bg-surface text-foreground h-7 rounded-md border px-1.5 text-[11.5px]"
            >
              <option value="" disabled>
                Pick
              </option>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
              <option value="off">Dollars are fine</option>
            </select>
          </label>
        )}
        {greeting === "unset" && (
          <div className="mt-3">
            <p className="text-muted text-[11.5px]">How should Jaguar cheer you?</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {GREETINGS.filter((g) => g.value !== "name").map((g) => (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => setGreeting(g.value)}
                  className="border-border hover:bg-foreground/5 h-7 rounded-full border px-2.5 text-[11.5px] font-medium"
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <ul className="mt-4 space-y-1.5 text-[12.5px] leading-snug">
          {r > 0 && risk > 0 && (
            <li className="flex gap-2">
              <Check className="text-brand mt-0.5 size-3.5 shrink-0" />
              <span>
                <span className="tabular font-semibold">{r.toFixed(1)}R</span>: you cashed out{" "}
                {r.toFixed(1)} times the {usd(risk)} you risked.
              </span>
            </li>
          )}
          {whyItWorked(trade, capture?.plan, away).map((line) => (
            <li key={line} className="flex gap-2">
              <Check className="text-brand mt-0.5 size-3.5 shrink-0" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      {feelingOn && (
        <div className="border-border border-t px-5 pt-3 pb-4">
          <p className="text-[12.5px] font-medium">How do you feel?</p>
          <div className="mt-2 grid grid-cols-4 gap-1">
            {FEELINGS.map((f) => {
              const [emoji, ...word] = f.split(" ");
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => pick(f)}
                  className="hover:bg-brand/10 flex flex-col items-center gap-0.5 rounded-lg py-1.5"
                >
                  <span className="text-[20px] leading-none" aria-hidden>
                    {emoji}
                  </span>
                  <span className="text-[10.5px] font-medium">{word.join(" ")}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="border-border bg-foreground/[0.02] flex items-center justify-between border-t px-5 py-2.5 text-[11.5px]">
        <button
          type="button"
          onClick={() => {
            setWinOn(false);
            onDone();
          }}
          className="text-muted hover:text-foreground underline-offset-2 hover:underline"
        >
          Don&apos;t show this
        </button>
        <Link
          href={`/journal/${trade.id}`}
          onClick={onDone}
          className="text-foreground inline-flex items-center gap-1 font-medium hover:underline"
        >
          Review the trade <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

/** Mounted once for the whole app (platform layout). */
export function WinCard() {
  const [enabled] = useLocalPref<boolean>(WIN_CARD_PREF, true);
  const [queue, setQueue] = useState<ClosedTrade[]>([]);

  useEffect(() => {
    if (!enabled) return;
    return onEngineEvent((e) => {
      if (!e.tradeId || e.tone !== "profit") return;
      const id = e.tradeId;
      // The engine announces a close just before it saves it: look once it's saved.
      window.setTimeout(() => {
        const t = getPaperState().closed.find((x) => x.id === id);
        if (!t || t.pnl <= 0) return;
        setQueue((q) => (q.some((x) => x.id === t.id) ? q : [...q, t]));
      }, 0);
    });
  }, [enabled]);

  // Escape closes the one showing.
  useEffect(() => {
    if (!queue.length) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setQueue((q) => q.slice(1));
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [queue.length]);

  const next = useCallback(() => setQueue((q) => q.slice(1)), []);
  const current = queue[0];
  if (!enabled || !current) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[61] flex items-start justify-center pt-[18vh]">
      <div>
        <WinBody key={current.id} trade={current} onDone={next} />
        {queue.length > 1 && (
          <p className="text-muted mt-2 text-center text-[11.5px]">
            {queue.length - 1} more win{queue.length > 2 ? "s" : ""} after this one
          </p>
        )}
      </div>
    </div>
  );
}
