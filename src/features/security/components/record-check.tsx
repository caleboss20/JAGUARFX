"use client";
/**
 * "Check my record" (in Settings): asks Jaguar's server referee
 * (app/api/verify, trade-referee.ts) to check the active paper account's
 * cloud copy against real market prices, and shows the answer in plain words.
 *
 * It's a check you run on yourself: nothing is shared or published. The
 * same referee will stand behind anything others trust later (leaderboards,
 * certificates).
 */
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { keyFor, useAccounts } from "@/features/trade/paper-engine";
import type { RefereeReport } from "../trade-referee";

type Answer = { report: RefereeReport } | { error: string };

export function RecordCheck() {
  const { active, list } = useAccounts();
  const name = list.find((a) => a.id === active)?.name ?? "this account";
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  async function check() {
    setBusy(true);
    setAnswer(null);
    try {
      const sb = supabase();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) {
        setAnswer({ error: "Sign in to check your record: the check reads your cloud save." });
        return;
      }
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ key: keyFor(active) }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<{
        report: RefereeReport;
        error: string;
      }>;
      setAnswer(
        json.report
          ? { report: json.report }
          : {
              error:
                json.error ??
                (res.status === 429
                  ? "Checked a lot already: try again in an hour."
                  : "The check didn't finish. Try again."),
            },
      );
    } catch {
      setAnswer({ error: "No connection to Jaguar's server. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="py-2.5">
      <p className="text-muted text-[12.5px] leading-relaxed">
        Jaguar&apos;s server checks <b className="text-foreground">{name}</b> against real market
        prices: every recent entry and exit really happened in that minute, each result matches its
        prices, and the balance adds up. Only you see the answer.
      </p>
      <button
        type="button"
        onClick={check}
        disabled={busy}
        className="bg-brand mt-2 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-60"
      >
        {busy ? "Checking…" : "Check my record"}
      </button>
      {answer && "error" in answer && (
        <p className="text-muted mt-2 text-[12.5px]">{answer.error}</p>
      )}
      {answer && "report" in answer && <ReportView report={answer.report} />}
    </div>
  );
}

function ReportView({ report }: { report: RefereeReport }) {
  const checked = report.trades.filter((t) => t.prices === "ok").length;
  const wrong = report.trades.filter((t) => t.prices === "wrong" || t.result === "wrong");
  return (
    <div className="mt-2 space-y-1 text-[12.5px]">
      <p className="text-foreground font-semibold">
        {report.clean ? "Your record checks out." : "Something in this record doesn't add up."}
      </p>
      <p className="text-muted tabular">
        {checked} of {report.trades.length} recent trades checked against real prices
        {report.trades.length - checked > checked
          ? " (older minute prices aren't kept by the providers)"
          : ""}
        . Balance:{" "}
        {report.balance === "ok"
          ? "adds up"
          : report.balance === "wrong"
            ? "doesn't add up"
            : "not checked"}
        {report.balanceNote ? ` (${report.balanceNote})` : ""}.
      </p>
      {wrong.slice(0, 5).map((t) => (
        <p key={t.id} className="text-muted">
          {t.symbol}: {t.note}
        </p>
      ))}
    </div>
  );
}
