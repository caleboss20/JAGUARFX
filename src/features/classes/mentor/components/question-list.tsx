"use client";
/** Writing the mentor's checklist: one box per question, with ready ones to add. */
import { Button } from "@/components/ui/button";
import { QUESTION_LIMITS, SUGGESTED_QUESTIONS } from "../../shared/rules/questions";
import { Field, Group, Pill } from "../../shared/components/form-field";

export function QuestionList({
  idPrefix,
  questions,
  onChange,
  problem,
  className,
}: {
  idPrefix: string;
  questions: string[];
  onChange: (questions: string[]) => void;
  problem?: string;
  className?: string;
}) {
  const room = questions.length < QUESTION_LIMITS.questions;
  const ideas = SUGGESTED_QUESTIONS.filter((q) => !questions.includes(q));
  return (
    <Group
      id={`${idPrefix}-questions`}
      label="Questions before each trade"
      hint="You'll read their answers beside the trade."
      problem={problem}
      className={className}
    >
      <div className="mt-2 space-y-3">
        {questions.map((q, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field
              id={`${idPrefix}-question-${i}`}
              label={`Question ${i + 1}`}
              dir="auto"
              maxLength={QUESTION_LIMITS.letters.max}
              value={q}
              onChange={(e) => onChange(questions.with(i, e.target.value))}
              className="flex-1"
            />
            <Button
              type="button"
              variant="ghost"
              aria-label={`Remove question ${i + 1}`}
              onClick={() => onChange(questions.toSpliced(i, 1))}
              className="h-11"
            >
              Remove
            </Button>
          </div>
        ))}
        {room && (
          <div className="flex flex-wrap gap-1.5">
            {ideas.map((q) => (
              <Pill key={q} on={false} onClick={() => onChange([...questions, q])}>
                {q}
              </Pill>
            ))}
            <Pill on={false} onClick={() => onChange([...questions, ""])}>
              Write my own
            </Pill>
          </div>
        )}
      </div>
    </Group>
  );
}
