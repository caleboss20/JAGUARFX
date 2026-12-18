"use client";
/** Laying out the levels students move up, one card for each. */
import { Button } from "@/components/ui/button";
import {
  GOALS,
  LEVEL_LIMITS,
  levelFormOf,
  levelRulesOf,
  SUGGESTED_LEVELS,
  type Goal,
  type LevelForm,
} from "../../shared/rules/levels";
import { NO_RULES } from "../../shared/rules/rules-form";
import { ruleAdvice, ruleProblems } from "../../shared/rules/trade-rules";
import { Field, Group, Pill, Select } from "../../shared/components/form-field";
import { RuleSwitches } from "./rule-switches";

const newLevel = (): LevelForm => ({
  id: crypto.randomUUID(),
  name: "",
  trades: "10",
  goal: "rules",
  inARow: false,
  task: "",
  rules: NO_RULES,
});

export function LevelsEditor({
  levels,
  onChange,
  timeZone,
  problem,
  className,
}: {
  levels: LevelForm[];
  onChange: (levels: LevelForm[]) => void;
  /** The class's: its midnight ends a day. */
  timeZone: string;
  problem?: string;
  className?: string;
}) {
  const change = (i: number, next: Partial<LevelForm>) =>
    onChange(levels.with(i, { ...levels[i], ...next }));
  return (
    <Group
      id="class-levels"
      label="Levels"
      hint={
        levels.length > 0
          ? "The trades that finish a level don't count for the next. Students move up by themselves."
          : ""
      }
      problem={problem}
      className={className}
    >
      {levels.length === 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onChange(SUGGESTED_LEVELS.map(levelFormOf))}
          >
            Start with three levels
          </Button>
          <Button type="button" variant="ghost" onClick={() => onChange([newLevel()])}>
            Make my own
          </Button>
        </div>
      ) : (
        <ol className="mt-2 space-y-3">
          {levels.map((l, i) => (
            <li key={l.id} className="border-border rounded-xl border p-4">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-semibold">Level {i + 1}</p>
                <button
                  type="button"
                  aria-label={`Remove level ${i + 1}`}
                  onClick={() => onChange(levels.toSpliced(i, 1))}
                  className="text-muted text-[13px] font-medium underline underline-offset-2"
                >
                  Remove
                </button>
              </div>
              <div className="mt-3 grid gap-4 @lg:grid-cols-2">
                <Field
                  id={`level-${i}-name`}
                  label="Name"
                  placeholder="Steady hands"
                  dir="auto"
                  maxLength={LEVEL_LIMITS.name.max}
                  value={l.name}
                  onChange={(e) => change(i, { name: e.target.value })}
                />
                <Select
                  id={`level-${i}-goal`}
                  label="To finish it"
                  value={l.goal}
                  onChange={(e) => change(i, { goal: e.target.value as Goal })}
                >
                  {Object.entries(GOALS).map(([goal, text]) => (
                    <option key={goal} value={goal}>
                      Trades {text}
                    </option>
                  ))}
                  <option value="chosen">Trades with rules I pick</option>
                  <option value="own">A goal I write</option>
                </Select>
                {l.goal === "own" ? (
                  <Field
                    id={`level-${i}-task`}
                    label="What they have to do"
                    placeholder="Explain a pullback to me on a call"
                    hint="You tick this off for each student."
                    dir="auto"
                    maxLength={LEVEL_LIMITS.task.max}
                    value={l.task}
                    onChange={(e) => change(i, { task: e.target.value })}
                    className="@lg:col-span-2"
                  />
                ) : (
                  <>
                    <Field
                      id={`level-${i}-trades`}
                      label="How many trades"
                      inputMode="numeric"
                      value={l.trades}
                      onChange={(e) => change(i, { trades: e.target.value })}
                    />
                    <div className="flex items-end gap-1.5 pb-1">
                      <Pill on={!l.inARow} onClick={() => change(i, { inARow: false })}>
                        In total
                      </Pill>
                      <Pill on={l.inARow} onClick={() => change(i, { inARow: true })}>
                        In a row
                      </Pill>
                    </div>
                  </>
                )}
              </div>
              {l.goal === "chosen" && (
                <div className="mt-4">
                  <p className="text-[13px] font-semibold">Rules for this level</p>
                  <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
                    A trade counts when it keeps every rule you switch on.
                  </p>
                  <RuleSwitches
                    idPrefix={`level-${i}`}
                    rules={l.rules}
                    onChange={(rules) => change(i, { rules })}
                    timeZone={timeZone}
                    problems={problem ? ruleProblems(levelRulesOf(l, timeZone)) : {}}
                    advice={ruleAdvice(levelRulesOf(l, timeZone))}
                    forLevel
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {levels.length > 0 && levels.length < LEVEL_LIMITS.levels && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => onChange([...levels, newLevel()])}
          className="mt-3"
        >
          Add a level
        </Button>
      )}
    </Group>
  );
}
