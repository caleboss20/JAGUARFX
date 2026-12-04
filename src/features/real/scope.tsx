"use client";
/**
 * Practice and the Broker journal are two separate places in the sidebar.
 *
 *   <AccountScope kind="practice">  Dashboard, Trade, Journal, Reports: always
 *                                   your paper trading (the practice account
 *                                   you used last)
 *   <AccountScope kind="real">      /real/...: always your imported history
 *                                   (or an invitation to import, if none yet)
 *
 * Under the hood both are accounts; entering a page quietly makes the right
 * one active, so the same Journal and Reports screens serve both places, and
 * their links stay in their own section (/journal/… or /real/journal/…).
 */
import { Landmark, Upload } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect } from "react";
import { switchAccount, useAccounts } from "@/features/trade/paper-engine";

const LAST_PRACTICE = "jaguar-last-practice-account";
const LAST_REAL = "jaguar-last-real-account";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

type Scope = { kind: "practice" | "real"; journal: string; reports: string };
const ScopeContext = createContext<Scope>({
  kind: "practice",
  journal: "/journal",
  reports: "/reports",
});

/** Where this section's Journal and Reports live ("/journal" or "/real/journal"). */
export function useScope(): Scope {
  return useContext(ScopeContext);
}

export function AccountScope({
  kind,
  children,
}: {
  kind: "practice" | "real";
  children: React.ReactNode;
}) {
  const { list, active } = useAccounts();
  const current = list.find((a) => a.id === active);
  const pool = list.filter((a) => (kind === "real" ? !!a.imported : !a.imported));
  const inScope = !!current && (kind === "real" ? !!current.imported : !current.imported);

  useEffect(() => {
    if (inScope) {
      try {
        localStorage.setItem(kind === "real" ? LAST_REAL : LAST_PRACTICE, active);
      } catch {}
      return;
    }
    const last = read(kind === "real" ? LAST_REAL : LAST_PRACTICE);
    const target = pool.find((a) => a.id === last) ?? pool[pool.length - 1];
    if (target) switchAccount(target.id, { quiet: true });
  }, [inScope, kind, active, pool]);

  const value: Scope =
    kind === "real"
      ? { kind, journal: "/real/journal", reports: "/real/reports" }
      : { kind, journal: "/journal", reports: "/reports" };

  if (kind === "real" && !pool.length) return <RealEmpty />;
  if (!inScope) return <div className="min-h-96" />;
  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

/** Broker journal with nothing imported yet: what it's for, and the way in. */
function RealEmpty() {
  return (
    <div className="mx-auto max-w-2xl py-10 text-center">
      <span className="bg-brand mx-auto grid size-12 place-items-center rounded-full">
        <Landmark className="size-6 text-white" aria-hidden />
      </span>
      <h1 className="mt-4 text-[22px] font-semibold tracking-tight">Your broker journal</h1>
      <p className="text-muted mx-auto mt-2 max-w-lg text-[14px] leading-relaxed">
        Trade at a broker with MetaTrader, cTrader or TradingView? Bring your history here. Jaguar
        journals every trade, replays it on the chart, and shows you where your money comes from and
        where it goes. It stays apart from your practice.
      </p>
      <Link
        href="/real/import"
        className="bg-brand mt-5 inline-flex h-10 items-center gap-2 rounded-md px-5 text-[13.5px] font-semibold text-white hover:opacity-90"
      >
        <Upload className="size-4" aria-hidden /> Import your history
      </Link>
    </div>
  );
}

/** If you have several imported histories: pick which one these pages show. */
export function RealAccountPicker() {
  const { list, active } = useAccounts();
  const real = list.filter((a) => a.imported);
  if (real.length < 2) return null;
  return (
    <select
      value={active}
      onChange={(e) => switchAccount(e.target.value, { quiet: true })}
      aria-label="Which imported history"
      className="border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]"
    >
      {real.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  );
}
