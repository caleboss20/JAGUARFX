/**
 * Top bar of the Trade page: title on the left, paper-account numbers on the right.
 *
 *   Trade · Paper account          Balance · Open P&L · Equity · Daily loss left
 *
 * Piece 1: static starting values (no trades exist yet). The paper-trading
 * engine (piece 3) will feed live Open P&L and Equity here.
 */
import { formatMoney } from "@/lib/format";
import { DEFAULT_GUARDRAILS, PAPER_ACCOUNT } from "../paper-account";

export function AccountBar() {
  const stats = [
    { label: "Balance", value: formatMoney(PAPER_ACCOUNT.startingBalance) },
    { label: "Open P&L", value: formatMoney(0) },
    { label: "Equity", value: formatMoney(PAPER_ACCOUNT.startingBalance) },
    { label: "Daily loss left", value: formatMoney(DEFAULT_GUARDRAILS.maxDailyLoss) },
  ];

  return (
    <header className="border-border bg-surface flex h-14 shrink-0 items-center justify-between gap-6 border-b px-5">
      <div className="flex items-baseline gap-3">
        <h1 className="text-lg font-semibold tracking-tight">Trade</h1>
        <span className="bg-brand/15 text-brand-ink rounded-full px-2 py-0.5 text-xs font-semibold">
          Paper account
        </span>
      </div>

      <dl className="flex gap-8">
        {stats.map((s) => (
          <div key={s.label} className="shrink-0">
            <dt className="text-muted text-xs">{s.label}</dt>
            <dd className="tabular text-sm font-semibold">{s.value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
