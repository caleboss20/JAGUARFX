"use client";
/** Laying out the levels students move up, one card for each. */
import { Button } from "@/components/ui/button";
import {
  GOALS,
  LEVEL_LIMITS,
  levelFormOf,
  SUGGESTED_LEVELS,
  type Goal,
  type LevelForm,
} from "../levels";
import { Field, Group, Pill, Select } from "./form-field";

const NEW_LEVEL: LevelForm = { name: "", trades: "10", goal: "rules", inARow: false };

export function LevelsEditor({
  levels,
  onChange,
  problem,
  className,
}: {
  levels: LevelForm[];
  onChange: (levels: LevelForm[]) => void;
  problem?: string;
  className?: string;
}) {
  const change = (i: number, next: Partial<LevelForm>) =>
    onChange(levels.with(i, { ...levels[i], ...next }));
  return (
    <Group
      id="class-levels"
      label="Levels"
      hint={levels.length > 0 ? "The trades that finish a level don't count for the next." : ""}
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
          <Button type="button" variant="ghost" onClick={() => onChange([NEW_LEVEL])}>
            Make my own
          </Button>
        </div>
      ) : (
        <ol className="mt-2 space-y-3">
          {levels.map((l, i) => (
            <li key={i} className="border-border rounded-xl border p-4">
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
              <div className="mt-3 grid gap-4 @lg:grid-cols-[1fr_90px_1fr]">
                <Field
                  id={`level-${i}-name`}
                  label="Name"
                  placeholder="Steady hands"
                  dir="auto"
                  maxLength={LEVEL_LIMITS.name.max}
                  value={l.name}
                  onChange={(e) => change(i, { name: e.target.value })}
                />
                <Field
                  id={`level-${i}-trades`}
                  label="Trades"
                  inputMode="numeric"
                  value={l.trades}
                  onChange={(e) => change(i, { trades: e.target.value })}
                />
                <Select
                  id={`level-${i}-goal`}
                  label="That count"
                  value={l.goal}
                  onChange={(e) => change(i, { goal: e.target.value as Goal })}
                >
                  {Object.entries(GOALS).map(([goal, text]) => (
                    <option key={goal} value={goal}>
                      Trades {text}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="mt-3 flex gap-1.5">
                <Pill on={!l.inARow} onClick={() => change(i, { inARow: false })}>
                  In total
                </Pill>
                <Pill on={l.inARow} onClick={() => change(i, { inARow: true })}>
                  In a row
                </Pill>
              </div>
            </li>
          ))}
        </ol>
      )}
      {levels.length > 0 && levels.length < LEVEL_LIMITS.levels && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => onChange([...levels, NEW_LEVEL])}
          className="mt-3"
        >
          Add a level
        </Button>
      )}
    </Group>
  );
}
