"use client";
/**
 * Paper accounts menu (like TradingView's): switch between named accounts,
 * create a new one with its own balance, reset or delete one. Every
 * destructive step asks first.
 */
import {
  ArrowLeft,
  Check,
  ChevronDown,
  History,
  Lock,
  Mountain,
  PawPrint,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DEFAULT_GUARDRAILS, maxDailyLoss, STARTING_BALANCE_OPTIONS } from "../paper-account";
import {
  createAccount,
  deleteAccount,
  peekBalance,
  resetAccount,
  switchAccount,
  useAccounts,
  usePaperAccount,
} from "../paper-engine";
import { openWildMode } from "../wild";
import { openApex } from "../apex";
import { confirmAction } from "./confirm-dialog";

const short = (a: number) => (a >= 1_000_000 ? "$1M" : a >= 1_000 ? `$${a / 1_000}k` : `$${a}`);

export function AccountMenu() {
  const { active, list } = useAccounts();
  const account = usePaperAccount();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"list" | "create" | "reset">("list");
  const [name, setName] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const current = list.find((a) => a.id === active) ?? list[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    setMode("list");
    setName("");
  }

  async function reset(amount: number) {
    close();
    const ok = await confirmAction({
      title: `Reset ${current.name} to ${formatMoney(amount)}?`,
      body: (
        <>
          This account&apos;s open positions, pending orders and trade history are deleted. Your
          daily loss limit becomes <b>{formatMoney(maxDailyLoss(amount))}</b> (
          {DEFAULT_GUARDRAILS.dailyLossPercent}% of the new balance). Other accounts are not
          touched.
        </>
      ),
      confirmLabel: "Reset account",
      cancelLabel: "Keep it",
      tone: "loss",
    });
    if (ok) resetAccount(amount);
  }

  async function remove(id: string, label: string) {
    close();
    const ok = await confirmAction({
      title: `Delete ${label}?`,
      body: <>Its positions, orders and trade history are deleted for good.</>,
      confirmLabel: "Delete account",
      cancelLabel: "Keep it",
      tone: "loss",
    });
    if (ok) deleteAccount(id);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        title="Paper accounts: switch, create or reset"
        className="border-border hover:bg-foreground/5 flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-semibold"
      >
        {current.wild &&
          (current.wild.apex ? (
            <Mountain className="text-brand-ink size-3.5" aria-label="Apex account" />
          ) : current.wild.lockedAt ? (
            <Lock className="text-brand-ink size-3.5" aria-label="Locked Wild account" />
          ) : (
            <PawPrint className="text-brand-ink size-3.5" aria-label="Wild account" />
          ))}
        <span className="max-w-28 truncate">{current.name}</span>
        <span className="text-muted tabular font-medium">{formatMoney(account.balance)}</span>
        <ChevronDown
          className={cn("text-muted size-3.5 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-2 w-72 rounded-lg border p-1.5 text-[12px] shadow-xl">
          {mode === "list" && (
            <>
              <p className="text-muted px-2 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
                Paper trading accounts
              </p>
              {[
                ...list.filter((a) => !a.imported && !a.challenge),
                ...list.filter((a) => a.challenge && !a.challenge.failedAt),
              ].map((a, i, all) => {
                const isActive = a.id === active;
                const firstChallenge = a.challenge && !all[i - 1]?.challenge;
                return (
                  <div key={a.id}>
                    {firstChallenge && (
                      <p className="text-muted mt-1.5 flex items-center justify-between px-2 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
                        Challenges
                        <Link
                          href="/challenges"
                          onClick={close}
                          className="text-brand-ink font-medium normal-case hover:underline"
                        >
                          All challenges
                        </Link>
                      </p>
                    )}
                    <div
                      className={cn(
                        "group flex items-center gap-2 rounded-md px-2 py-1.5",
                        isActive ? "bg-foreground/5" : "hover:bg-foreground/5",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          switchAccount(a.id);
                          close();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Check className={cn("size-3.5 shrink-0", !isActive && "invisible")} />
                        {a.challenge && (
                          <Trophy
                            className="text-brand-ink size-3 shrink-0"
                            aria-label="Challenge"
                          />
                        )}
                        <span className="truncate font-medium">{a.name}</span>
                        {a.imported && (
                          <History
                            className="text-muted size-3 shrink-0"
                            aria-label="Imported history"
                          />
                        )}
                        {a.wild &&
                          (a.wild.apex ? (
                            <Mountain
                              className="text-brand-ink size-3 shrink-0"
                              aria-label="Apex"
                            />
                          ) : a.wild.lockedAt ? (
                            <Lock className="text-brand-ink size-3 shrink-0" aria-label="Locked" />
                          ) : (
                            <PawPrint
                              className="text-brand-ink size-3 shrink-0"
                              aria-label="Wild"
                            />
                          ))}
                        <span className="text-muted tabular ml-auto">
                          {formatMoney(peekBalance(a.id))}
                        </span>
                      </button>
                      {!isActive &&
                        !a.wild?.lockedAt &&
                        !(a.challenge && !a.challenge.failedAt && !a.challenge.passedAt) && (
                          <button
                            type="button"
                            onClick={() => void remove(a.id, a.name)}
                            aria-label={`Delete ${a.name}`}
                            title="Delete this account"
                            className="text-muted hover:text-loss grid size-6 shrink-0 place-items-center rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
              <div className="border-border my-1.5 border-t" />
              <button
                type="button"
                onClick={() => setMode("create")}
                className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 font-medium"
              >
                <Plus className="size-3.5" /> Create account…
              </button>
              <Link
                href="/challenges"
                onClick={close}
                className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 font-medium"
              >
                <Trophy className="text-brand-ink size-3.5" /> Start a prop-firm challenge…
              </Link>
              {current.challenge ? (
                <p className="text-muted flex items-center gap-2 px-2 py-1.5">
                  <Lock className="size-3.5" /> Challenges can&apos;t be reset, like at the firm
                </p>
              ) : current.wild?.lockedAt ? (
                <p className="text-muted flex items-center gap-2 px-2 py-1.5">
                  <Lock className="size-3.5" /> {current.name} is locked: no reset
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode("reset")}
                  className="hover:bg-foreground/5 text-muted hover:text-foreground flex w-full items-center gap-2 rounded-md px-2 py-1.5"
                >
                  <RotateCcw className="size-3.5" /> Reset {current.name}…
                  {current.wild && (
                    <span className="ml-auto text-[10.5px]">goes on your record</span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  close();
                  openWildMode();
                }}
                className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 font-medium"
              >
                <PawPrint className="text-brand-ink size-3.5" /> Wild mode…
              </button>
              <button
                type="button"
                onClick={() => {
                  close();
                  openApex();
                }}
                className="hover:bg-foreground/5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 font-medium"
              >
                <Mountain className="text-brand-ink size-3.5" /> Apex…
              </button>
              <p className="text-muted px-2 pt-1.5 pb-1 text-[10.5px] leading-snug">
                Only the ticked account trades live. Open trades in other accounts wait until you
                switch back.
              </p>
            </>
          )}

          {mode === "create" && (
            <div className="p-1.5">
              <p className="font-semibold">New paper account</p>
              <p className="text-muted mt-1 text-[10.5px] leading-snug">
                Practise a different plan or balance without touching your other accounts.
              </p>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                placeholder={`Account ${list.length + 1}`}
                aria-label="Account name"
                className="border-border focus:border-brand mt-3 h-8 w-full rounded-md border bg-transparent px-2 outline-none"
              />
              <p className="text-muted mt-3 mb-1.5 text-[10.5px]">Starting balance</p>
              <div className="grid grid-cols-3 gap-1.5">
                {STARTING_BALANCE_OPTIONS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => {
                      createAccount(name, amount);
                      close();
                    }}
                    className="border-border hover:border-brand hover:bg-brand/10 tabular h-8 rounded-md border font-semibold"
                  >
                    {short(amount)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMode("list")}
                className="text-muted hover:text-foreground mt-3 flex items-center gap-1 text-[11px]"
              >
                <ArrowLeft className="size-3" /> Back
              </button>
            </div>
          )}

          {mode === "reset" && (
            <div className="p-1.5">
              <p className="font-semibold">Reset {current.name}</p>
              <p className="text-muted mt-1 text-[10.5px] leading-snug">
                Start this account again from a new balance. Guardrails scale with it.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {STARTING_BALANCE_OPTIONS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => void reset(amount)}
                    className="border-border hover:border-brand hover:bg-brand/10 tabular h-8 rounded-md border font-semibold"
                  >
                    {short(amount)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMode("list")}
                className="text-muted hover:text-foreground mt-3 flex items-center gap-1 text-[11px]"
              >
                <ArrowLeft className="size-3" /> Back
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
