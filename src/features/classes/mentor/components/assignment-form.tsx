"use client";
/**
 * Set an assignment: live trades, or the same past chart for everyone. It
 * starts with the class's rules and questions, or with a saved one from the
 * library, and any of it can be different just this once.
 */
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MARKETS } from "@/features/market/symbols";
import { chartRules } from "../../shared/rules/chart-task";
import {
  ANY_MARKET,
  assignmentProblems,
  type AssignmentDraft,
  type MentorClass,
} from "../../shared/rules/class-rules";
import { cleanText, typedNumber } from "../../shared/rules/class-text";
import { cityOf, dateIn, endOfDay, momentIn } from "../../shared/rules/class-time";
import { questionsOf } from "../../shared/rules/questions";
import { rulesFormOf, rulesOf } from "../../shared/rules/rules-form";
import { everyWeek, fitsInWeek } from "../../shared/rules/task-dates";
import type { TaskTemplate } from "../task-library";
import { ruleAdvice, ruleProblems, rulesText, type Problems } from "../../shared/rules/trade-rules";
import { ChartPicker } from "./chart-picker";
import { Choice, Field, Select } from "../../shared/components/form-field";
import { QuestionList } from "./question-list";
import { RuleSwitches } from "./rule-switches";

/** How many weeks ahead one assignment can be set. */
const WEEKS = [1, 2, 4, 8, 12];

type FormProps = {
  /** Its markets, rules, questions and clock are the starting point. */
  cls: MentorClass;
  /** A saved one to start from instead. */
  from?: TaskTemplate;
  now: number;
  onSave: (drafts: AssignmentDraft[]) => void;
  onCancel: () => void;
};

/** The form, with the library beside it when there is something in it. */
export function AssignmentForm({
  from,
  library,
  ...props
}: FormProps & { library: TaskTemplate[] }) {
  const [start, setStart] = useState(from);
  return (
    <div className="border-border bg-surface min-w-0 rounded-2xl border p-6">
      <h2 className="text-[17px] font-semibold">New assignment</h2>
      {library.length > 0 && (
        <Select
          id="task-from"
          label="Start from"
          value={start?.id ?? ""}
          onChange={(e) => setStart(library.find((t) => t.id === e.target.value))}
          className="mt-5"
        >
          <option value="">A new one</option>
          {library.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </Select>
      )}
      {/* Another starting point fills in every box again */}
      <Body key={start?.id ?? "new"} from={start} {...props} />
    </div>
  );
}

/** The form itself. It starts again when another saved assignment is picked. */
function Body({ cls, from, now, onSave, onCancel }: FormProps) {
  const today = dateIn(now, cls.timeZone);
  const [onChart, setOnChart] = useState(!!from?.chart);
  const [chart, setChart] = useState(from?.chart ?? null);
  const [title, setTitle] = useState(from?.title ?? "");
  const [symbol, setSymbol] = useState(from?.symbol ?? cls.markets[0] ?? ANY_MARKET);
  const [trades, setTrades] = useState(String(from && !from.chart ? from.trades : 5));
  const [rules, setRules] = useState(() => rulesFormOf(from ?? cls));
  const [questions, setQuestions] = useState(from?.questions ?? cls.questions);
  const [firstDay, setFirstDay] = useState(today);
  const [due, setDue] = useState("");
  const [weeks, setWeeks] = useState(1);
  const [tried, setTried] = useState(false);

  const taught = MARKETS.filter(
    (m) => cls.markets.length === 0 || cls.markets.includes(m.symbol) || m.symbol === symbol,
  );
  const typed = rulesOf(rules, cls.timeZone);
  const chosen = onChart ? { ...chartRules(typed), countBroken: true } : typed;
  const draft: AssignmentDraft = {
    title: cleanText(title),
    symbol,
    trades: onChart ? 1 : typedNumber(trades),
    ...chosen,
    questions: questionsOf(questions),
    chart: onChart ? chart : null,
    // Today starts now; another day starts at its first minute.
    startsAt: firstDay === today ? now : momentIn(firstDay, "00:00", cls.timeZone),
    dueAt: endOfDay(due, cls.timeZone),
  };
  const repeats = onChart ? 1 : weeks;
  const found: Problems<AssignmentDraft> & { weeks?: string } = assignmentProblems(draft, now);
  if (onChart && !chart) found.chart = "Show a moment first, then set the assignment.";
  if (repeats > 1 && !found.dueAt && !found.startsAt && !fitsInWeek(draft))
    found.weeks = "To repeat, it has to end within 7 days.";
  const problems = tried ? found : {};

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (Object.keys(found).length === 0) onSave(everyWeek(draft, repeats));
      }}
    >
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Choice
          on={!onChart}
          onClick={() => setOnChart(false)}
          title="Live trades"
          text="They trade the real market in their own time."
        />
        <Choice
          on={onChart}
          onClick={() => {
            setOnChart(true);
            if (symbol === ANY_MARKET) setSymbol(taught[0].symbol);
          }}
          title="Same chart for everyone"
          text="One past moment, played candle by candle. Compare what each did."
        />
        <Field
          id="task-title"
          label="What should they do?"
          placeholder={onChart ? "What would you do here?" : "Five clean trades at the London open"}
          maxLength={60}
          dir="auto"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          problem={problems.title}
          className="sm:col-span-2"
        />
        <Select
          id="task-market"
          label="Market"
          value={symbol}
          onChange={(e) => {
            setSymbol(e.target.value);
            setChart(null); // the candles belong to the market they came from
          }}
          problem={problems.symbol}
          className={onChart ? "sm:col-span-2" : undefined}
        >
          {!onChart && <option value={ANY_MARKET}>Any market</option>}
          {taught.map((m) => (
            <option key={m.symbol} value={m.symbol}>
              {m.displayName}
            </option>
          ))}
        </Select>
        {onChart ? (
          <ChartPicker
            // Another market starts the search again.
            key={symbol}
            symbol={symbol}
            timeZone={cls.timeZone}
            now={now}
            chart={chart}
            onChange={setChart}
            problem={problems.chart}
          />
        ) : (
          <Field
            id="task-trades"
            label="How many trades"
            inputMode="numeric"
            value={trades}
            onChange={(e) => setTrades(e.target.value)}
            problem={problems.trades}
          />
        )}
        <Field
          id="task-start"
          label="First day"
          type="date"
          min={today}
          hint="A later day prepares it ahead."
          value={firstDay}
          onChange={(e) => setFirstDay(e.target.value)}
          problem={problems.startsAt}
        />
        <Field
          id="task-due"
          label="Last day"
          type="date"
          min={firstDay}
          hint={`Ends at midnight, ${cityOf(cls.timeZone)} time.`}
          value={due}
          onChange={(e) => setDue(e.target.value)}
          problem={problems.dueAt}
        />
        {!onChart && (
          <Select
            id="task-weeks"
            label="Repeat"
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            problem={problems.weeks}
          >
            {WEEKS.map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "Just once" : `Every week for ${n} weeks`}
              </option>
            ))}
          </Select>
        )}
      </div>

      <Changeable
        title="Rules for this assignment"
        lines={rulesText(chosen)}
        none="No rules"
        // Something inside needs another look, so it can't stay closed.
        open={tried && Object.keys(ruleProblems(chosen)).length > 0}
      >
        <RuleSwitches
          idPrefix="task"
          rules={rules}
          onChange={setRules}
          timeZone={cls.timeZone}
          // Once they have tried to save, what's wrong follows what they type.
          problems={tried ? ruleProblems(chosen) : {}}
          advice={ruleAdvice(chosen)}
          onChart={onChart}
        />
      </Changeable>
      <Changeable
        title="Checklist for this assignment"
        lines={draft.questions}
        none="No questions before a trade"
        open={!!problems.questions}
      >
        <QuestionList
          idPrefix="task"
          questions={questions}
          onChange={setQuestions}
          problem={problems.questions}
        />
      </Changeable>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button type="submit" className="h-11 px-6 font-semibold">
          {repeats > 1 ? `Set ${repeats} assignments` : "Set assignment"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="h-11">
          Cancel
        </Button>
        {Object.keys(problems).length > 0 && (
          <p role="alert" className="text-brand-ink text-[13px] font-medium">
            Some answers above need another look.
          </p>
        )}
      </div>
    </form>
  );
}

/** What the class already has, a line each, until the mentor wants it different here. */
function Changeable({
  title,
  lines,
  none,
  open,
  children,
}: {
  title: string;
  lines: string[];
  none: string;
  open: boolean;
  children: ReactNode;
}) {
  const [changing, setChanging] = useState(false);
  if (changing || open)
    return (
      <div className="mt-6">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <div className="mt-3">{children}</div>
      </div>
    );
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <button
          type="button"
          aria-label={`Change: ${title}`}
          onClick={() => setChanging(true)}
          className="text-[13px] font-medium underline underline-offset-2"
        >
          Change
        </button>
      </div>
      <ul className="text-muted tabular mt-1 space-y-0.5 text-[13px] leading-relaxed">
        {(lines.length > 0 ? lines : [none]).map((line) => (
          <li key={line} dir="auto" className="first-letter:uppercase">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
