"use client";
/**
 * Four ways back to an old post: search, a month, the mentor's topics, and what was saved. They
 * work together. Nothing that leads nowhere is offered: no topics, no topic list.
 */
import { Field, Pill, Select } from "../components/form-field";
import { EVERYTHING, monthName, type Looking, type Shelves } from "./post";

export function LibraryFilters({
  shelves,
  looking,
  onLook,
  canSave,
}: {
  shelves: Shelves;
  looking: Looking;
  onLook: (looking: Looking) => void;
  /** Students save posts; a mentor has them all anyway. */
  canSave: boolean;
}) {
  const { months, topics, kept } = shelves;
  const isLooking = looking.find || looking.month || looking.topic || looking.kept;
  return (
    <search className="block">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          id="post-search"
          type="search"
          label="Search"
          placeholder="wick, risk, London..."
          maxLength={100}
          className="min-w-52 flex-1"
          value={looking.find}
          onChange={(e) => onLook({ ...looking, find: e.target.value })}
        />
        {months.length > 1 && (
          <Select
            id="post-month"
            label="Go back to"
            className="w-52"
            value={looking.month ?? ""}
            onChange={(e) => onLook({ ...looking, month: e.target.value || null })}
          >
            <option value="">The newest</option>
            {months.map(([month, n]) => (
              <option key={month} value={month}>
                {monthName(month)} ({n})
              </option>
            ))}
          </Select>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canSave && (kept > 0 || looking.kept) && (
          <Pill on={looking.kept} onClick={() => onLook({ ...looking, kept: !looking.kept })}>
            Saved {kept}
          </Pill>
        )}
        {topics.map(([topic, n]) => (
          <Pill
            key={topic}
            on={looking.topic === topic}
            onClick={() => onLook({ ...looking, topic: looking.topic === topic ? null : topic })}
          >
            <bdi>{topic}</bdi> {n}
          </Pill>
        ))}
        {isLooking && (
          <button
            type="button"
            onClick={() => onLook(EVERYTHING)}
            className="text-muted hover:text-foreground px-2 text-[13px] font-medium underline underline-offset-2"
          >
            Show all
          </button>
        )}
      </div>
    </search>
  );
}
