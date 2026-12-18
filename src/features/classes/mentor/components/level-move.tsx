"use client";
/**
 * Where one student is on the mentor's path, and the mentor's say over it: tick
 * off a goal the mentor wrote, or put the student on any level. A slip of the
 * finger is undone with one click.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Student } from "../../shared/rules/class-rules";
import {
  levelDone,
  nextLevelId,
  standingMove,
  type Level,
  type LevelAt,
  type LevelMove as Move,
} from "../../shared/rules/levels";
import { Pill } from "../../shared/components/form-field";
import { shortDay } from "../../shared/components/words";

/** What a mentor can do with levels. */
export type LevelActions = {
  onMove: (studentId: string, to: string | null) => void;
  onUndoMove: (studentId: string) => void;
};

/** The mentor always has the last word: a move by hand counts above what the trades say. */
export function LevelMove({
  student,
  levels,
  at,
  moves,
  timeZone,
  onMove,
  onUndoMove,
}: {
  student: Student;
  levels: Level[];
  at: LevelAt;
  moves: Move[];
  timeZone: string;
} & LevelActions) {
  const [choosing, setChoosing] = useState(false);
  const level: Level | undefined = levels[at.index];
  const last = standingMove(levels, moves, student.id);
  const first = student.name.split(" ")[0];
  return (
    <div className="text-[13px]">
      <p className="tabular font-semibold">
        {level ? (
          <>
            Level {at.index + 1}, <bdi>{level.name}</bdi>
          </>
        ) : (
          "Finished every level"
        )}
      </p>
      {level && (
        <p dir="auto" className="text-muted tabular mt-0.5 leading-snug break-words">
          {levelDone(level, at.done)}
        </p>
      )}
      {last && (
        <p className="text-muted tabular mt-0.5">
          You moved them on {shortDay(last.at, timeZone)}.{" "}
          <button
            type="button"
            onClick={() => onUndoMove(student.id)}
            className="text-foreground font-medium underline underline-offset-2"
          >
            Undo
          </button>
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {level?.goal === "own" && (
          <Button
            type="button"
            variant="secondary"
            className="h-9"
            onClick={() => onMove(student.id, nextLevelId(levels, at.index))}
          >
            {first} has done this
          </Button>
        )}
        <button
          type="button"
          aria-expanded={choosing}
          onClick={() => setChoosing(!choosing)}
          className="font-medium underline underline-offset-2"
        >
          {choosing ? "Keep as it is" : "Move by hand"}
        </button>
      </div>
      {choosing && (
        <div role="group" aria-label={`Move ${student.name} to`} className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {[...levels.map((l) => l.id), null].map((id, i) => (
              <Pill
                key={id ?? "end"}
                on={i === at.index}
                disabled={i === at.index}
                className="max-w-full truncate"
                onClick={() => {
                  onMove(student.id, id);
                  setChoosing(false);
                }}
              >
                {id === null ? "Finished" : `${i + 1}. ${levels[i].name}`}
              </Pill>
            ))}
          </div>
          <p className="text-muted mt-2 text-[12.5px]">Their count starts at zero there.</p>
        </div>
      )}
    </div>
  );
}
