"use client";
/**
 * Settings > Your level: Cub, Wild and Apex side by side, the path a trader
 * climbs. Each says in plain words what it is and what it asks of you; the
 * one you're trading on is marked. Wild and Apex open their own screens,
 * Wild and Apex are both locked from the first second, like real accounts.
 */
import Link from "next/link";
import {
  Cat,
  GraduationCap,
  History,
  Lock,
  MessageSquareText,
  Mountain,
  PawPrint,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNow } from "@/features/plan/use-now";
import { APEX_WILD_DAYS, openApex } from "@/features/trade/apex";
import { apexAccessNow, switchAccount, useAccounts } from "@/features/trade/paper-engine";
import { openWildMode } from "@/features/trade/wild";

const LEVELS = [
  {
    id: "cub",
    name: "Cub",
    icon: Cat,
    tagline: "Learn the moves",
    points: [
      { icon: Wallet, text: "$10 to $100,000 practice money" },
      { icon: RotateCcw, text: "Reset any time" },
      { icon: MessageSquareText, text: "Every trade explained" },
    ],
  },
  {
    id: "wild",
    name: "Wild",
    icon: PawPrint,
    tagline: "Make it count",
    points: [
      { icon: Wallet, text: "$10 to $100,000: what you'd really deposit" },
      { icon: History, text: "No reset, no top-up. Blown stays on your record" },
      { icon: Lock, text: "Locked from the first second" },
    ],
  },
  {
    id: "apex",
    name: "Apex",
    icon: Mountain,
    tagline: "As real as it gets",
    points: [
      {
        icon: GraduationCap,
        text: `Earned: ${APEX_WILD_DAYS} days in Wild above your line, ending 5% up`,
      },
      { icon: Wallet, text: "Your Wild money moves in. No free money" },
      { icon: Lock, text: "Locked from the first second, strict rules" },
    ],
  },
] as const;

export function LevelCard() {
  const accounts = useAccounts();
  const now = useNow();
  const info = accounts.list.find((x) => x.id === accounts.active) ?? accounts.list[0];
  const current = info.wild?.apex ? "apex" : info.wild ? "wild" : "cub";
  const cubAccount = accounts.list.find((x) => !x.wild);
  const apex = now ? apexAccessNow(now) : null;
  const hasApex = accounts.list.some((x) => x.wild?.apex && !x.wild.blownAt);

  function go(id: (typeof LEVELS)[number]["id"]) {
    if (id === "wild") openWildMode();
    else if (id === "apex") openApex();
    else if (cubAccount) switchAccount(cubAccount.id);
  }

  return (
    <section className="border-border bg-surface rounded-xl border px-4 py-3">
      <h2 className="text-muted pb-1 text-[10.5px] font-semibold tracking-[0.1em] uppercase">
        Your level
      </h2>
      <p className="text-muted text-[12px] leading-relaxed">
        The jaguar grows up. Start as a Cub, prove yourself in Wild, earn Apex. Wild and Apex lock,
        like a real account, so climb when you&apos;re ready. Cub is always there to practise.{" "}
        <Link
          href="/guide#levels"
          className="text-brand-ink font-medium underline underline-offset-2"
        >
          Explain it simply
        </Link>
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 pb-1">
        {LEVELS.map((l) => {
          const here = current === l.id;
          const status =
            l.id === "apex"
              ? hasApex
                ? "Yours"
                : apex?.ok
                  ? "Ready to open"
                  : "Not earned yet"
              : null;
          return (
            <div
              key={l.id}
              className={cn(
                "flex flex-col rounded-lg border p-3",
                here ? "border-brand bg-brand/5" : "border-border",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid size-8 place-items-center rounded-full",
                    here ? "bg-brand" : "bg-foreground/[0.06]",
                  )}
                >
                  <l.icon className={cn("size-4", here ? "text-white" : "text-muted")} />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold">{l.name}</p>
                  <p className="text-muted text-[11px]">{l.tagline}</p>
                </div>
              </div>
              <ul className="mt-2.5 flex-1 space-y-1 text-[11.5px] leading-snug">
                {l.points.map((p) => (
                  <li key={p.text} className="text-muted flex gap-1.5">
                    <p.icon className="text-foreground mt-px size-3.5 shrink-0" aria-hidden />
                    {p.text}
                  </li>
                ))}
              </ul>
              {status && !here && (
                <p className="text-muted mt-2 flex items-center gap-1 text-[11px]">
                  {!apex?.ok && !hasApex && <Lock className="size-3" />} {status}
                </p>
              )}
              <button
                type="button"
                onClick={() => go(l.id)}
                disabled={here && l.id === "cub"}
                className={cn(
                  "mt-3 h-8 rounded-md text-[12px] font-semibold",
                  here
                    ? "bg-brand text-white disabled:opacity-100"
                    : "border-border hover:bg-foreground/5 border",
                )}
              >
                {here
                  ? l.id === "cub"
                    ? "You're here"
                    : `You're here · open`
                  : l.id === "cub"
                    ? cubAccount
                      ? `Practise on ${cubAccount.name}`
                      : "No Cub account"
                    : l.id === "wild"
                      ? "Open Wild mode"
                      : "See what it takes"}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
