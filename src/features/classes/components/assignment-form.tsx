"use client";
/** Set an assignment: which market, how many trades, the risk limit and the last day. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MARKETS } from "@/features/market/symbols";
import {
  ANY_MARKET,
  assignmentProblems,
  endOfDay,
  riskFromText,
  type AssignmentDraft,
  type RiskLimit,
} from "../class-rules";
import { Field, FIELD_BOX } from "./form-field";

export function AssignmentForm({
  maxRiskPct,
  onSave,
  onCancel,
}: {
  /** The class's own limit, as a starting point. */
  maxRiskPct: RiskLimit;
  onSave: (d: AssignmentDraft) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [symbol, setSymbol] = useState("EUR_USD");
  const [trades, setTrades] = useState("5");
  const [risk, setRisk] = useState(maxRiskPct === null ? "" : String(maxRiskPct));
  const [due, setDue] = useState("");
  const [problems, setProblems] = useState<ReturnType<typeof assignmentProblems>>({});

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const draft: AssignmentDraft = {
          title,
          symbol,
          trades: trades.trim() ? Number(trades) : NaN,
          maxRiskPct: riskFromText(risk),
          dueAt: endOfDay(due),
        };
        const found = assignmentProblems(draft, Date.now());
        setProblems(found);
        if (Object.keys(found).length === 0) onSave(draft);
      }}
      className="border-border bg-surface rounded-2xl border p-6"
    >
      <h2 className="text-[17px] font-semibold">New assignment</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field
          id="task-title"
          label="What should they do?"
          placeholder="Five clean trades at the London open"
          maxLength={60}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          problem={problems.title}
          className="sm:col-span-2"
        />
        <div>
          <label htmlFor="task-market" className="text-[13px] font-semibold">
            Market
          </label>
          <select
            id="task-market"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className={`${FIELD_BOX} mt-1.5`}
          >
            <option value={ANY_MARKET}>Any market</option>
            {MARKETS.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>
        <Field
          id="task-trades"
          label="How many trades"
          inputMode="numeric"
          value={trades}
          onChange={(e) => setTrades(e.target.value)}
          problem={problems.trades}
        />
        <Field
          id="task-risk"
          label="Most to risk per trade (%)"
          inputMode="decimal"
          placeholder="No limit"
          hint="Leave it empty for no limit."
          value={risk}
          onChange={(e) => setRisk(e.target.value)}
          problem={problems.maxRiskPct}
        />
        <Field
          id="task-due"
          label="Last day"
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          problem={problems.dueAt}
        />
      </div>
      <div className="mt-4 flex gap-2">
        <Button type="submit" className="h-11 px-6 font-semibold">
          Set assignment
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="h-11">
          Cancel
        </Button>
      </div>
    </form>
  );
}
