"use client";
/**
 * Set an assignment: which market, how many trades and the last day. It starts
 * with the class's rules, and any of them can be different just this once.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MARKETS } from "@/features/market/symbols";
import {
  ANY_MARKET,
  assignmentProblems,
  type AssignmentDraft,
  type MentorClass,
} from "../class-rules";
import { cleanText, typedNumber } from "../class-text";
import { cityOf, endOfDay } from "../class-time";
import { rulesFormOf, rulesOf } from "../rules-form";
import { ruleAdvice, ruleProblems, rulesText } from "../trade-rules";
import { Field, Select } from "./form-field";
import { RuleSwitches } from "./rule-switches";

export function AssignmentForm({
  cls,
  now,
  onSave,
  onCancel,
}: {
  /** Its markets, rules and clock are the starting point. */
  cls: MentorClass;
  now: number;
  onSave: (d: AssignmentDraft) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [symbol, setSymbol] = useState(cls.markets[0] ?? ANY_MARKET);
  const [trades, setTrades] = useState("5");
  const [rules, setRules] = useState(() => rulesFormOf(cls));
  const [changingRules, setChangingRules] = useState(false);
  const [due, setDue] = useState("");
  const [tried, setTried] = useState(false);
  const [problems, setProblems] = useState<ReturnType<typeof assignmentProblems>>({});
  const taught = cls.markets.length
    ? MARKETS.filter((m) => cls.markets.includes(m.symbol))
    : MARKETS;
  const chosen = rulesOf(rules, cls.timeZone);
  const inWords = rulesText(chosen);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const draft: AssignmentDraft = {
          title: cleanText(title),
          symbol,
          trades: typedNumber(trades),
          ...chosen,
          dueAt: endOfDay(due, cls.timeZone),
        };
        const found = assignmentProblems(draft, now);
        setProblems(found);
        setTried(true);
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
          id="task-due"
          label="Last day"
          type="date"
          hint={`Ends at midnight, ${cityOf(cls.timeZone)} time.`}
          value={due}
          onChange={(e) => setDue(e.target.value)}
          problem={problems.dueAt}
        />
      </div>
      <div className="mt-6">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-[13px] font-semibold">Rules for this assignment</h3>
          {!changingRules && (
            <button
              type="button"
              onClick={() => setChangingRules(true)}
              className="text-[13px] font-medium underline underline-offset-2"
            >
              Change them
            </button>
          )}
        </div>
        {changingRules ? (
          <div className="mt-3">
            <RuleSwitches
              idPrefix="task"
              rules={rules}
              onChange={setRules}
              timeZone={cls.timeZone}
              // Once they have tried to save, what's wrong follows what they type.
              problems={tried ? ruleProblems(chosen) : {}}
              advice={ruleAdvice(chosen)}
            />
          </div>
        ) : (
          <p className="text-muted tabular mt-1 text-[13px] leading-relaxed first-letter:uppercase">
            {inWords.length > 0 ? `${inWords.join(", ")}.` : "No rules."}
          </p>
        )}
      </div>
      <div className="mt-5 flex gap-2">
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
