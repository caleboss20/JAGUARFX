"use client";
/**
 * Creating a class: one short form, with the class taking shape beside it as
 * they type. New mentors come here from the welcome page (mentor-welcome.tsx).
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { classProblems, riskFromText, riskText, type ClassDraft } from "../class-rules";
import { Field } from "./form-field";

/** Quick picks; any other amount can be typed. */
const BALANCES = [2_500, 5_000, 10_000, 50_000];

export function CreateClass({
  onCreate,
  onBack,
}: {
  onCreate: (d: ClassDraft) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [risk, setRisk] = useState("");
  const [tried, setTried] = useState(false);

  const draft: ClassDraft = {
    name,
    startingBalance: balance.trim() ? Number(balance) : NaN,
    maxRiskPct: riskFromText(risk),
  };
  const problems = classProblems(draft);
  const shown = tried ? problems : {};

  return (
    <div className="@container mx-auto max-w-5xl py-2">
      <button
        type="button"
        onClick={onBack}
        className="text-muted hover:text-foreground text-[13.5px] font-medium"
      >
        Back
      </button>
      <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight @2xl:text-[38px]">
        Create your class
      </h1>
      <p className="text-muted mt-2 text-[15px]">
        Three quick answers. You invite students and set assignments next.
      </p>

      <div className="mt-6 grid gap-5 @3xl:grid-cols-[1fr_320px]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (Object.keys(problems).length === 0) onCreate(draft);
          }}
          className="border-border bg-surface rounded-2xl border p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="class-name"
              label="Class name"
              placeholder="London Session Class"
              maxLength={40}
              hint="Your students see this name."
              value={name}
              onChange={(e) => setName(e.target.value)}
              problem={shown.name}
              className="sm:col-span-2"
            />
            <div>
              <Field
                id="class-balance"
                label="Starting balance ($)"
                inputMode="decimal"
                placeholder="2500"
                hint="Paper money. Any amount you want."
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                problem={shown.startingBalance}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BALANCES.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={draft.startingBalance === b}
                    onClick={() => setBalance(String(b))}
                    className={cn(
                      "tabular h-8 rounded-full border px-3 text-[12.5px] font-medium transition-colors",
                      draft.startingBalance === b
                        ? "border-foreground bg-foreground text-background"
                        : "border-border text-muted hover:text-foreground",
                    )}
                  >
                    ${b.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
            </div>
            <Field
              id="class-risk"
              label="Most to risk per trade (%)"
              inputMode="decimal"
              placeholder="No limit"
              hint="Your choice. Leave it empty for no limit."
              value={risk}
              onChange={(e) => setRisk(e.target.value)}
              problem={shown.maxRiskPct}
            />
          </div>
          <Button type="submit" className="mt-6 h-11 px-6 font-semibold">
            Create class
          </Button>
        </form>

        <div className="bg-surface-raised flex flex-col rounded-2xl p-6">
          <p className="text-muted text-[12.5px]">What each student starts with</p>
          <p className="mt-3 truncate text-[17px] font-semibold">{name.trim() || "Your class"}</p>
          <p className="font-display tabular mt-1 text-[34px] font-semibold tracking-tight">
            {problems.startingBalance
              ? "Any amount"
              : `$${draft.startingBalance.toLocaleString("en-US")}`}
          </p>
          <p className="text-muted tabular mt-1 text-[13px]">
            {problems.maxRiskPct ? "Check the risk limit" : `With ${riskText(draft.maxRiskPct)}`}
          </p>
          <div className="border-border mt-6 border-t pt-4 text-[13px] leading-relaxed @3xl:mt-auto">
            <p className="font-semibold">You see class trades only.</p>
            <p className="text-muted">Students&apos; own practice accounts stay private.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
