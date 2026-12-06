"use client";
/**
 * Challenges page, under your tries: how ready you are for each challenge
 * (3 passes in a row = ready, with the certificate), the rule that ends your
 * tries most, and whether your own practice trades would pass each firm.
 */
import { useMemo, useState } from "react";
import { Award, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { peekAccount } from "@/features/trade/paper-engine";
import { PRESETS } from "../rules";
import { readiness, READY_AFTER, ruleFit, tryResults, type Readiness } from "../readiness";
import type { ChallengeView } from "../use-challenge";
import { Certificate } from "./certificate";

export function ReadinessPanel({ all }: { all: ChallengeView[] }) {
  const list = useMemo(
    () =>
      readiness(
        tryResults(
          all.map((v) => ({
            preset: v.c.preset,
            size: v.state.startingBalance,
            tryNo: v.c.tryNo,
            phase: v.c.phase,
            since: v.c.since,
            failedAt: v.c.failedAt,
            failRule: v.c.failRule,
            passedAt: v.c.passedAt,
            days: v.check.days,
          })),
        ),
      ),
    [all],
  );
  const [cert, setCert] = useState<Readiness | null>(null);

  return (
    <section className="space-y-8">
      {list.length > 0 && (
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight">Your readiness</h2>
          <p className="text-muted mt-1.5 text-[14px] leading-6">
            Ready means {READY_AFTER} passes in a row on the same challenge. Then the paid one is
            worth a try.
          </p>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((r) => (
              <article
                key={r.preset.id}
                className="border-border bg-surface flex flex-col rounded-2xl border p-5"
              >
                <p className="text-muted text-[12.5px] font-medium">{r.preset.firmName}</p>
                <p className="text-[17px] font-semibold tracking-tight">{r.preset.name}</p>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <p className="tabular text-[34px] leading-none font-bold tracking-tight">
                    {r.pct}%
                  </p>
                  <p className="text-muted text-right text-[12.5px]">
                    {r.streak} of {READY_AFTER} passes in a row
                  </p>
                </div>
                <div className="mt-3 flex gap-1.5" aria-hidden>
                  {Array.from({ length: READY_AFTER }, (_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-2 flex-1 rounded-full",
                        i < r.streak ? "bg-profit" : "bg-surface-raised",
                      )}
                    />
                  ))}
                </div>
                <p className="text-muted mt-4 text-[13px] leading-6">
                  {r.tries} {r.tries === 1 ? "try" : "tries"}: {r.passes} passed, {r.fails} failed.
                  {r.mostFail &&
                    ` Most fails: ${r.mostFail.rule === "daily" ? "the daily loss limit" : "the max loss line"} (${r.mostFail.count} of ${r.fails}).`}
                </p>
                {r.ready ? (
                  <button
                    type="button"
                    onClick={() => setCert(r)}
                    className="bg-brand mt-4 flex h-10 items-center justify-center gap-2 rounded-lg text-[13.5px] font-semibold text-white"
                  >
                    <Award className="size-4" /> See your certificate
                  </button>
                ) : (
                  <p className="text-muted mt-4 text-[12.5px]">
                    {READY_AFTER - r.streak} more {READY_AFTER - r.streak === 1 ? "pass" : "passes"}{" "}
                    in a row for the certificate.
                  </p>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      <RuleFitTable />

      {cert && <Certificate r={cert} onClose={() => setCert(null)} />}
    </section>
  );
}

/** Your Main practice trades, played through each firm's rules (phase 1). */
function RuleFitTable() {
  const main = peekAccount("main");
  const closed = main.closed;
  if (closed.length < 5) return null;
  const presets = PRESETS.filter((p) => p.steps !== 0);
  return (
    <div>
      <h2 className="text-[22px] font-semibold tracking-tight">Would your trades pass?</h2>
      <p className="text-muted mt-1.5 text-[14px] leading-6">
        Your {closed.length} closed trades on Main, played through each challenge&apos;s first phase
        on a{" "}
        {main.startingBalance.toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        })}{" "}
        account. Closed results only: a loss while a trade was open could have failed sooner.
      </p>
      <div className="border-border bg-surface mt-5 divide-y rounded-2xl border">
        {presets.map((p) => {
          const f = ruleFit(p, main.startingBalance, closed);
          return (
            <div key={p.id} className="border-border flex items-start gap-3 px-5 py-3.5">
              <span
                className={cn(
                  "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
                  f.result === "passed"
                    ? "bg-profit/15 text-profit"
                    : f.result === "failed"
                      ? "bg-loss/15 text-loss"
                      : "bg-surface-raised text-muted",
                )}
              >
                {f.result === "passed" ? (
                  <Check className="size-3.5" />
                ) : f.result === "failed" ? (
                  <X className="size-3.5" />
                ) : (
                  <span className="text-[11px] font-bold">–</span>
                )}
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">
                  {p.firmName} {p.name}
                </p>
                <p className="text-muted text-[13px]">{f.text}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
