"use client";
/**
 * Everyone's answer to the same chart, side by side: what they did, how it
 * ended, and, for the one you pick, the trade drawn on the chart with what
 * they wrote.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { entryOf, isPossible, outcomeOf, type ChartMoment } from "../../shared/rules/chart-task";
import { marketName, type Assignment, type Progress } from "../../shared/rules/class-rules";
import { breakDetail } from "../../shared/rules/trade-rules";
import { Figures, FLAT_CARD } from "../../shared/components/figures";
import { Replies } from "../../shared/components/replies";
import { Face } from "../../shared/components/face";
import { TaskChart } from "./task-chart";
import { resultColour, rText } from "../../shared/components/words";

const ENDED = {
  stop: "Hit the stop",
  target: "Hit the target",
  end: "Still open at the end",
} as const;

type Did = "bought" | "sold" | "stayed out" | "haven't answered";
const DID: Did[] = ["bought", "sold", "stayed out", "haven't answered"];

/** Which of the four piles a student belongs in. */
function didWhat(p: Progress): Did {
  if (!p.answer) return "haven't answered";
  if (!p.answer.trade) return "stayed out";
  return p.answer.trade.side === "buy" ? "bought" : "sold";
}

/** The trade they took, if they took one that fits this chart. */
function tradeIn(chart: ChartMoment, p: Progress) {
  const t = p.answer?.trade;
  return t && isPossible(chart, t) ? t : null;
}

/** The piles first, then the one student the mentor picked. */
export function ChartAnswers({
  task,
  chart,
  progress,
  first,
}: {
  task: Assignment;
  chart: ChartMoment;
  progress: Progress[];
  /** Whose answer shows before the mentor picks anyone. */
  first?: string;
}) {
  const [picked, setPicked] = useState(first);
  // Best result first; those who stayed out, then those who haven't answered, come after.
  const result = (p: Progress) => {
    const t = tradeIn(chart, p);
    return t ? outcomeOf(chart, t).r : null;
  };
  const rows = [...progress].sort(
    (x, y) =>
      (result(y) ?? -Infinity) - (result(x) ?? -Infinity) ||
      DID.indexOf(didWhat(x)) - DID.indexOf(didWhat(y)),
  );
  const open = rows.find((p) => p.student.id === picked) ?? rows[0];
  const trade = tradeIn(chart, open);

  return (
    <div className="space-y-5">
      <Figures
        figures={DID.map((did) => ({
          value: String(progress.filter((p) => didWhat(p) === did).length),
          text: did,
        }))}
      />
      <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label="The chart" className={cn(FLAT_CARD, "min-w-0 p-5")}>
          <div className="mb-4 flex items-center gap-3">
            <Face student={open.student} />
            <div className="min-w-0">
              <h2 dir="auto" className="truncate text-[16px] font-semibold">
                {open.student.name}
              </h2>
              <p className="text-muted text-[13px]">{storyOf(chart, open)}</p>
            </div>
          </div>
          <TaskChart
            // A new student starts the chart again, with their own lines.
            key={open.student.id}
            chart={chart}
            symbol={task.symbol}
            trade={trade}
            whole={trade !== null}
          />
          {open.trades[0]?.breaks.map((b) => (
            <p key={b} className="text-brand-ink mt-3 text-[13px] font-medium">
              {breakDetail(b, task, marketName(task.symbol))}
            </p>
          ))}
          <Replies questions={task.questions} replies={open.answer?.replies} />
        </section>

        <section aria-label="Everyone's answers" className="space-y-2">
          {rows.map((p) => {
            const r = result(p);
            const t = tradeIn(chart, p);
            return (
              <button
                key={p.student.id}
                type="button"
                aria-pressed={p === open}
                onClick={() => setPicked(p.student.id)}
                className={cn(
                  "flex w-full items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors",
                  p === open
                    ? "border-foreground/40 bg-surface-raised"
                    : "border-border bg-surface hover:bg-surface-raised",
                )}
              >
                <Face student={p.student} />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-[14.5px] font-semibold">
                    {p.student.name}
                  </span>
                  <span className="text-muted block text-[12.5px] first-letter:uppercase">
                    {p.answer ? didWhat(p) : "hasn't answered"}
                    {t && `, ${ENDED[outcomeOf(chart, t).reason].toLowerCase()}`}
                  </span>
                  {p.standing === "look" && (
                    <span className="text-brand-ink block text-[12.5px] font-medium">
                      Broke a rule
                    </span>
                  )}
                </span>
                {r !== null && (
                  <span
                    className={cn("tabular shrink-0 text-[14px] font-semibold", resultColour(r))}
                  >
                    {rText(r)}
                  </span>
                )}
              </button>
            );
          })}
        </section>
      </div>
    </div>
  );
}

/** "Bought after 2 candles. Hit the target." */
function storyOf(chart: ChartMoment, p: Progress): string {
  if (!p.answer) return "Hasn't answered yet.";
  const t = tradeIn(chart, p);
  if (!t) return "Looked at the chart and stayed out.";
  const waited = t.entryAt - (chart.shown - 1);
  const when =
    waited === 0 ? "right away" : `after ${waited} ${waited === 1 ? "candle" : "candles"}`;
  const reward =
    t.target === null
      ? "no target"
      : `aiming for ${(Math.abs(t.target - entryOf(chart, t)) / Math.abs(entryOf(chart, t) - t.stop)).toFixed(1)} times the risk`;
  return `${t.side === "buy" ? "Bought" : "Sold"} ${when}, ${t.riskPct}% risked, ${reward}.`;
}
