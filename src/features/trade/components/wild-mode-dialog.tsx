"use client";
/**
 * The Wild mode screen (opened from the account menus).
 *
 *   Not on a Wild account: what Wild mode is, in plain words, and "Start a
 *   Wild account" with the amount you'd really deposit.
 *   On a Wild account: its status (locked from the first second, like a real
 *   account: only blowing it or graduating to Apex ends it) and your record.
 */
import { useLocalMoney } from "@/features/currency/use-local-money";
import { Lock, PawPrint, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createAccount, peekBalance, switchAccount, useAccounts } from "../paper-engine";
import {
  closeWildMode,
  MONEY_SOURCES,
  type MoneySource,
  moneyInLife,
  REAL_DEPOSITS,
  SAVE_MONTHS,
  recordLine,
  useWildModeOpen,
  useWildRecord,
} from "../wild";

const RULES = [
  {
    title: "Start with what you'd really deposit",
    text: "$10, $500, $25,000: whatever you'd really put in a real account, and where it would come from. Not money you'd never have.",
  },
  {
    title: "Locked from the first second",
    text: "Like a real account: no reset, no top-up, no delete, no switching it off. The money you start with is the money you have.",
  },
  {
    title: "Only blowing it ends it",
    text: "Lose 90% and it's blown: written on your record for good, and your streak starts again. Then you can open a new Wild account. Or stay above your line (10% under your start) for 30 days in a row, trade on 10 different days, end 5% up, and graduate to Apex.",
  },
] as const;

const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function WildModeDialog() {
  const open = useWildModeOpen();
  const ref = useRef<HTMLDialogElement>(null);
  const accounts = useAccounts(); // re-render when the account flags change
  const record = useWildRecord();
  const [deposit, setDeposit] = useState<number>(500);
  const [name, setName] = useState("");
  const [source, setSource] = useState<MoneySource | null>(null);
  const [months, setMonths] = useState<number | null>(null);
  const ready = source === "A prop firm" || (source !== null && months !== null);
  const [understood, setUnderstood] = useState(false);
  const local = useLocalMoney(); // your own currency too

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    setUnderstood(false);
    closeWildMode();
  };

  const info = open
    ? (accounts.list.find((x) => x.id === accounts.active) ?? accounts.list[0])
    : null;
  const wild = info?.wild?.apex ? undefined : info?.wild; // Apex has its own screen
  /** Your one Wild account still in play (not blown), if it isn't the one trading now. */
  const otherWild = accounts.list.find(
    (x) => x.wild && !x.wild.apex && !x.wild.blownAt && !x.wild.graduatedAt && x.id !== info?.id,
  );

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby="wild-title"
      className="bg-surface text-foreground border-border m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border p-0 backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      {open && info && (
        <div className="p-5">
          <div className="flex items-start gap-3">
            <span className="bg-brand grid size-10 shrink-0 place-items-center rounded-full">
              <PawPrint className="size-5 text-white" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="wild-title" className="text-[16px] font-semibold">
                Wild mode
              </h2>
              <p className="text-muted mt-0.5 text-[12.5px] leading-snug">
                Paper money, treated like real money. For when you want the discipline to count.
              </p>
              <Link
                href="/guide#wild"
                onClick={closeWildMode}
                className="text-brand-ink mt-1 inline-block text-[12px] font-medium underline underline-offset-2"
              >
                Explain it simply
              </Link>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="text-muted hover:text-foreground grid size-7 place-items-center rounded-md"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* ---- Not a Wild account: explain, then start one ---- */}
          {!wild && (
            <>
              <ol className="mt-5 space-y-3">
                {RULES.map((r, i) => (
                  <li key={r.title} className="flex gap-3">
                    <span className="text-brand-ink w-4 shrink-0 text-[12px] font-semibold tabular-nums">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold">{r.title}</p>
                      <p className="text-muted mt-0.5 text-[12px] leading-relaxed">{r.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}

          {/* ---- A Wild account ---- */}
          {wild && (
            <div className="mt-5">
              <div className="border-border flex items-center gap-3 rounded-lg border p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold">{info.name}</p>
                  <p className="text-muted text-[12px]">
                    Wild since {day(wild.since)} · {formatMoney(peekBalance(info.id))}
                  </p>
                  {wild.source && (
                    <p className="text-muted text-[12px]">
                      This money is {moneyInLife(wild.source as MoneySource, wild.saveMonths ?? 0)}.
                    </p>
                  )}
                </div>
                <span className="bg-brand flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white">
                  <Lock className="size-3" aria-hidden /> Locked forever
                </span>
              </div>

              {wild.blownAt && (
                <p className="bg-loss/10 text-loss mt-3 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
                  Blown on {day(wild.blownAt)}. It stays exactly like this, on your record. Start a
                  new Wild account below when you&apos;re ready.
                </p>
              )}

              {wild.graduatedAt && (
                <p className="bg-brand/10 mt-3 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
                  Graduated to Apex on {day(wild.graduatedAt)}. Its money moved there, and it&apos;s
                  on your record as a win.
                </p>
              )}

              {!wild.blownAt && !wild.graduatedAt && (
                <p className="text-muted mt-3 text-[12.5px] leading-relaxed">
                  No resets, no top-ups, no way back, like a real account. Every trade here counts.
                  Make it count.
                </p>
              )}
            </div>
          )}

          {/* ---- Start one (also after a blown account) ---- */}
          {/* ---- One Wild account at a time ---- */}
          {!wild && otherWild && (
            <div className="border-border mt-5 border-t pt-4">
              <p className="text-[13px] font-semibold">Your Wild account is {otherWild.name}</p>
              <p className="text-muted mt-0.5 text-[12px] leading-relaxed">
                One Wild account at a time, like a real broker account you grow over years. A new
                one opens only if this one is blown.
              </p>
              <button
                type="button"
                onClick={() => switchAccount(otherWild.id)}
                className="bg-brand mt-3 h-10 w-full rounded-md text-[13px] font-semibold text-white hover:opacity-90"
              >
                Trade on {otherWild.name}
              </button>
            </div>
          )}

          {(!wild || wild.blownAt || wild.graduatedAt) && !otherWild && (
            <div className="border-border mt-5 border-t pt-4">
              <p className="text-[13px] font-semibold">
                {wild ? "Start a new Wild account" : "Start a Wild account"}
              </p>
              <p className="text-muted mt-0.5 text-[12px]">
                It&apos;s a new account. Your other accounts stay exactly as they are.
              </p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                placeholder="Wild"
                aria-label="Account name"
                className="border-border focus:border-brand mt-3 h-9 w-full rounded-md border bg-transparent px-2.5 text-[13px] outline-none"
              />
              <p className="text-muted mt-3 mb-1.5 text-[11.5px]">
                How much would you really deposit?
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {REAL_DEPOSITS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setDeposit(amount)}
                    aria-pressed={deposit === amount}
                    className={cn(
                      "h-9 rounded-md border text-[12.5px] font-semibold tabular-nums",
                      deposit === amount
                        ? "border-brand bg-brand/10"
                        : "border-border hover:bg-foreground/5",
                    )}
                  >
                    {formatMoney(amount).replace(".00", "")}
                  </button>
                ))}
              </div>
              <p className="text-muted mt-4 mb-1.5 text-[11.5px]">
                Where would this money come from?
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {MONEY_SOURCES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSource(s)}
                    aria-pressed={source === s}
                    className={cn(
                      "h-9 rounded-md border text-[12.5px] font-medium",
                      source === s
                        ? "border-brand bg-brand/10"
                        : "border-border hover:bg-foreground/5",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {source && source !== "A prop firm" && (
                <>
                  <p className="text-muted mt-4 mb-1.5 text-[11.5px]">
                    How long did it take you (or would it take you) to save it?
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SAVE_MONTHS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMonths(m)}
                        aria-pressed={months === m}
                        className={cn(
                          "h-9 rounded-md border text-[12.5px] font-medium",
                          months === m
                            ? "border-brand bg-brand/10"
                            : "border-border hover:bg-foreground/5",
                        )}
                      >
                        {m >= 60
                          ? "5+ years"
                          : m >= 12
                            ? `${m / 12} year${m > 12 ? "s" : ""}`
                            : `${m} month${m > 1 ? "s" : ""}`}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {ready && (
                <p className="bg-foreground/[0.04] mt-3 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
                  {formatMoney(deposit).replace(".00", "")}
                  {local ? ` (≈ ${local(deposit)})` : ""} is{" "}
                  <span className="font-semibold">{moneyInLife(source!, months ?? 0)}</span>. Trade
                  it like that.
                </p>
              )}
              <label className="mt-4 flex cursor-pointer items-start gap-2 text-[12.5px] leading-relaxed">
                <input
                  type="checkbox"
                  checked={understood}
                  onChange={(e) => setUnderstood(e.target.checked)}
                  className="accent-brand mt-1"
                />
                I understand: from the first second there&apos;s no reset, no top-up and no way out.
                Only blowing it ends it, and that stays on my record.
              </label>
              <button
                type="button"
                disabled={!ready || !understood}
                onClick={() => {
                  createAccount(name || "Wild", deposit, true, {
                    source: source!,
                    saveMonths: months ?? 0,
                  });
                  setName("");
                  setSource(null);
                  setMonths(null);
                  setUnderstood(false);
                }}
                className="bg-brand mt-4 h-10 w-full rounded-md text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
              >
                Start with {formatMoney(deposit).replace(".00", "")}. Locked forever
              </button>
            </div>
          )}

          {/* ---- Your record ---- */}
          <div className="border-border mt-5 border-t pt-4">
            <p className="text-[13px] font-semibold">Your record</p>
            {record.length ? (
              <ul className="mt-2 space-y-1.5">
                {record.map((e) => (
                  <li key={e.id} className="text-[12.5px] leading-snug">
                    <span
                      className={
                        e.how === "blown"
                          ? "text-loss"
                          : e.how === "graduated"
                            ? "font-medium"
                            : "text-muted"
                      }
                    >
                      {recordLine(e)}
                    </span>
                    <span className="text-muted"> · {day(e.endedAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted mt-1 text-[12.5px]">Clean so far. Nothing blown.</p>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
