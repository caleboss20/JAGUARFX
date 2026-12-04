"use client";
/**
 * The Wild mode screen (opened from the account menus).
 *
 *   Not on a Wild account: what Wild mode is, in plain words, and "Start a
 *   Wild account" with the amount you'd really deposit.
 *   On a Wild account: its status, the lock (3 taps, each says what you give
 *   up; the third locks it for good), and your record.
 */
import { Check, Lock, LockOpen, PawPrint, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  createAccount,
  leaveWild,
  lockWild,
  peekBalance,
  switchAccount,
  useAccounts,
} from "../paper-engine";
import {
  closeWildMode,
  LOCK_TAPS,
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
    title: "Every reset stays on your record",
    text: "Blow it and it's written down. Your streak starts again too. Real accounts don't forget, and neither does this one.",
  },
  {
    title: "Lock it, and there's no way back",
    text: "Tap the lock 3 times and the account can never be reset, topped up, deleted or switched back. Ever.",
  },
] as const;

/** What each tap on the lock says. */
const TAP_LINES = ["No more resets.", "No more top-ups.", "You can't undo this. Ever."] as const;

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
  const [taps, setTaps] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    setTaps(0);
    setLeaving(false);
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
                {wild.lockedAt ? (
                  <span className="bg-brand flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white">
                    <Lock className="size-3" aria-hidden /> Locked since {day(wild.lockedAt)}
                  </span>
                ) : (
                  <span className="bg-foreground/[0.06] text-muted flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium">
                    <LockOpen className="size-3" aria-hidden /> Not locked
                  </span>
                )}
              </div>

              {wild.blownAt && (
                <p className="bg-loss/10 text-loss mt-3 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
                  Blown on {day(wild.blownAt)}.{" "}
                  {wild.lockedAt
                    ? "It's locked, so it stays exactly like this. Start a new Wild account when you're ready."
                    : "Reset it from the account menu to try again. That stays on your record."}
                </p>
              )}

              {wild.graduatedAt && (
                <p className="bg-brand/10 mt-3 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
                  Graduated to Apex on {day(wild.graduatedAt)}. Its money moved there, and it&apos;s
                  on your record as a win.
                </p>
              )}

              {wild.blownAt || wild.graduatedAt ? null : wild.lockedAt ? (
                <p className="text-muted mt-3 text-[12.5px] leading-relaxed">
                  No resets, no top-ups, no way back. Every trade here counts. Make it count.
                </p>
              ) : (
                <div className="mt-4">
                  <p className="text-[13px] font-semibold">Lock it for good</p>
                  <p className="text-muted mt-0.5 text-[12px] leading-relaxed">
                    Tap the lock {LOCK_TAPS} times. Read each line: after the last tap there is no
                    unlock.
                  </p>
                  <div className="mt-3 flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        const next = taps + 1;
                        if (next >= LOCK_TAPS) {
                          lockWild(info.id);
                          setTaps(0);
                        } else setTaps(next);
                      }}
                      aria-label={`Lock ${info.name}: tap ${taps + 1} of ${LOCK_TAPS}`}
                      className={cn(
                        "grid size-16 shrink-0 place-items-center rounded-full border-2 transition-colors",
                        taps === 0
                          ? "border-border hover:border-brand"
                          : "border-brand bg-brand/10",
                      )}
                    >
                      <Lock className={cn("size-6", taps ? "text-brand-ink" : "text-muted")} />
                    </button>
                    <div className="min-w-0">
                      <div className="flex gap-1.5" aria-hidden>
                        {Array.from({ length: LOCK_TAPS }, (_, i) => (
                          <span
                            key={i}
                            className={cn(
                              "h-1.5 w-8 rounded-full",
                              i < taps ? "bg-brand" : "bg-foreground/10",
                            )}
                          />
                        ))}
                      </div>
                      <ul className="mt-2 space-y-0.5 text-[12.5px]" aria-live="polite">
                        {TAP_LINES.map((line, i) => (
                          <li
                            key={line}
                            className={cn(
                              "flex items-center gap-1.5",
                              i < taps ? "font-semibold" : "text-muted",
                            )}
                          >
                            <Check
                              className={cn("size-3.5", i < taps ? "text-brand-ink" : "invisible")}
                            />
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  {taps > 0 && (
                    <button
                      type="button"
                      onClick={() => setTaps(0)}
                      className="text-muted hover:text-foreground mt-2 text-[12px] underline"
                    >
                      Not now
                    </button>
                  )}
                  <div className="border-border mt-4 border-t pt-3">
                    {leaving ? (
                      <p className="text-[12px]">
                        Turn Wild mode off for {info.name}? That goes on your record too.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            leaveWild(info.id);
                            setLeaving(false);
                          }}
                          className="font-semibold underline"
                        >
                          Yes, turn it off
                        </button>{" "}
                        <button
                          type="button"
                          onClick={() => setLeaving(false)}
                          className="text-muted underline"
                        >
                          Keep it
                        </button>
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setLeaving(true)}
                        className="text-muted hover:text-foreground text-[12px]"
                      >
                        Turn Wild mode off for this account
                      </button>
                    )}
                  </div>
                </div>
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
                  {formatMoney(deposit).replace(".00", "")} is{" "}
                  <span className="font-semibold">{moneyInLife(source!, months ?? 0)}</span>. Trade
                  it like that.
                </p>
              )}
              <button
                type="button"
                disabled={!ready}
                onClick={() => {
                  createAccount(name || "Wild", deposit, true, {
                    source: source!,
                    saveMonths: months ?? 0,
                  });
                  setName("");
                  setSource(null);
                  setMonths(null);
                }}
                className="bg-brand mt-4 h-10 w-full rounded-md text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
              >
                Start with {formatMoney(deposit).replace(".00", "")}
              </button>
              <p className="text-muted mt-2 text-center text-[11.5px]">
                You can lock it later, once you&apos;re sure.
              </p>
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
              <p className="text-muted mt-1 text-[12.5px]">
                Clean so far. Nothing blown, nothing reset.
              </p>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
