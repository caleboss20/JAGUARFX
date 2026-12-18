"use client";
/** Set an assignment: which market, how many trades, the risk limit and the last day. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MARKETS } from "@/features/market/symbols";
import {
  ANY_MARKET,
  assignmentProblems,
  limitFromText,
  type AssignmentDraft,
  type MentorClass,
} from "../class-rules";
import { cleanText, typedNumber } from "../class-text";
import { cityOf, endOfDay } from "../class-time";
import { Field, Select } from "./form-field";
import { dayLimitText } from "./words";

export function AssignmentForm({
  cls,
  onSave,
  onCancel,
}: {
  /** Its markets, limits and clock are the starting point. */
  cls: MentorClass;
  onSave: (d: AssignmentDraft) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [symbol, setSymbol] = useState(cls.markets[0] ?? ANY_MARKET);
  const [trades, setTrades] = useState("5");
  const [risk, setRisk] = useState(cls.maxRiskPct === null ? "" : String(cls.maxRiskPct));
  const [due, setDue] = useState("");
  const [problems, setProblems] = useState<ReturnType<typeof assignmentProblems>>({});
  const taught = cls.markets.length
    ? MARKETS.filter((m) => cls.markets.includes(m.symbol))
    : MARKETS;
  const dayLimits = dayLimitText(cls);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const draft: AssignmentDraft = {
          title: cleanText(title),
          symbol,
          trades: typedNumber(trades),
          maxRiskPct: limitFromText(risk),
          dueAt: endOfDay(due, cls.timeZone),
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
        <Select
          id="task-market"
          label="Market"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
        >
          <option value={ANY_MARKET}>Any market</option>
          {taught.map((m) => (
            <option key={m.symbol} value={m.symbol}>
              {m.displayName}
            </option>
          ))}
        </Select>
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
          hint={`Ends at midnight, ${cityOf(cls.timeZone)} time.`}
          value={due}
          onChange={(e) => setDue(e.target.value)}
          problem={problems.dueAt}
        />
      </div>
      {dayLimits.length > 0 && (
        <p className="text-muted tabular mt-4 text-[13px]">
          Your class limits apply too: {dayLimits.join(", ")}.
        </p>
      )}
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
