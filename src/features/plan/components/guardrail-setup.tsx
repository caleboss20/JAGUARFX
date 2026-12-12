"use client";
/**
 * "First, set your risk management": shown once in the order panel, before
 * your first trade. Everyone chooses their own guardrails (compulsory), but
 * the values are yours: pick a starting point, change any number, switch a
 * daily limit off (0). Saved to your active plan; edit later in Strategy.
 * It also says, once, to treat the practice money like your own.
 */
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PLAN_SECTION } from "@/config/site";
import { cn } from "@/lib/utils";
import { DEFAULT_RISK } from "../plan-rules";
import { chooseGuardrails, useActivePlan } from "../plan-store";
import { NumberRule } from "./plan-page";

type Pick = { riskPerTradePct: number; maxTradesPerDay: number; dailyLossPct: number };

const STARTS: { name: string; hint: string; risk: Pick }[] = [
  {
    name: "Careful",
    hint: "Small risks while you learn",
    risk: { riskPerTradePct: 0.5, maxTradesPerDay: 2, dailyLossPct: 2 },
  },
  {
    name: "Balanced",
    hint: "What most pros start with",
    risk: { riskPerTradePct: 1, maxTradesPerDay: 3, dailyLossPct: 3 },
  },
  {
    name: "Bold",
    hint: "Bigger swings, up and down",
    risk: { riskPerTradePct: 2, maxTradesPerDay: 5, dailyLossPct: 6 },
  },
];

export function GuardrailSetup({ balance }: { balance: number }) {
  const plan = useActivePlan();
  const [risk, setRisk] = useState<Pick>(() => {
    const r = plan?.risk ?? DEFAULT_RISK;
    return {
      riskPerTradePct: r.riskPerTradePct,
      maxTradesPerDay: r.maxTradesPerDay,
      dailyLossPct: r.dailyLossPct,
    };
  });
  const set = (patch: Partial<Pick>) => setRisk((r) => ({ ...r, ...patch }));
  const money = (pct: number) => `$${Math.round((balance * pct) / 100).toLocaleString("en-US")}`;
  const same = (p: Pick) =>
    p.riskPerTradePct === risk.riskPerTradePct &&
    p.maxTradesPerDay === risk.maxTradesPerDay &&
    p.dailyLossPct === risk.dailyLossPct;

  return (
    <section className="border-brand/25 bg-brand/[0.03] rounded-lg border p-3">
      <h3 className="flex items-center gap-1.5 text-[11.5px] font-semibold">
        <ShieldCheck className="text-brand size-4" /> First, set your risk management
      </h3>
      <p className="text-muted mt-1 text-[10.5px] leading-snug">
        Decide how much you can lose <b className="text-foreground">before</b> you trade. These are
        your guardrails: pick a starting point, then make any number your own.
      </p>
      <p className="mt-1.5 text-[10.5px] leading-snug">
        <b>Treat this like your own money.</b>{" "}
        <span className="text-muted">
          The money here isn&apos;t real, but your habits are. How you trade here is how you&apos;ll
          trade when it counts: a reflection of you.
        </span>
      </p>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {STARTS.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={same(s.risk)}
            onClick={() => setRisk(s.risk)}
            title={s.hint}
            className={cn(
              "rounded-md border px-1.5 py-1.5 text-center transition-colors",
              same(s.risk)
                ? "border-brand bg-surface shadow-sm"
                : "border-border hover:border-brand/50",
            )}
          >
            <span className="block text-[11px] font-semibold">{s.name}</span>
            <span className="text-muted block text-[9.5px] leading-tight">{s.hint}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-2">
        <NumberRule
          compact
          label="Risk per trade"
          tip="The most you can lose on one trade if your stop loss is hit, as a share of your account."
          value={risk.riskPerTradePct}
          suffix="%"
          step={0.25}
          min={0.1}
          max={100}
          note={money(risk.riskPerTradePct)}
          onChange={(v) => set({ riskPerTradePct: v })}
        />
        <NumberRule
          compact
          label="Trades a day"
          tip="Stop after this many trades in a day. Fewer, better trades usually win. Switch off for no limit."
          value={risk.maxTradesPerDay}
          whenOn={3}
          step={1}
          min={0}
          max={100}
          onChange={(v) => set({ maxTradesPerDay: v })}
        />
        <NumberRule
          compact
          label="Daily loss"
          tip="If your losses today reach this, stop for the day. One bad day can't blow your account. Switch off for no limit."
          value={risk.dailyLossPct}
          whenOn={3}
          suffix="%"
          step={0.5}
          min={0}
          max={100}
          note={risk.dailyLossPct ? money(risk.dailyLossPct) : undefined}
          onChange={(v) => set({ dailyLossPct: v })}
        />
      </div>

      <button
        type="button"
        onClick={() => chooseGuardrails(risk)}
        className="bg-brand text-brand-foreground mt-3 h-8 w-full rounded-md text-[11px] font-semibold hover:opacity-90"
      >
        Save my guardrails
      </button>
      <p className="text-muted mt-1.5 text-center text-[10px]">
        Change them any time, with more options, in{" "}
        <Link href="/plan" className="text-foreground underline underline-offset-2">
          {PLAN_SECTION}
        </Link>
        .
      </p>
    </section>
  );
}
