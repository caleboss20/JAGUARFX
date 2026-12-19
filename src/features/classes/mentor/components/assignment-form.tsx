"use client";
/**
 * Set an assignment: live trades, or the same past chart for everyone. It
 * starts with the class's rules and questions, or with a saved one from the
 * library, and any of it can be different just this once.
 *
 * Nothing reaches students until the mentor presses "Post to students" and says
 * yes in the window that names the class. "Save as draft" keeps the form exactly
 * as it is, half finished or not (task-drafts.ts), and "Preview" shows it the way
 * a student will read it.
 */
import { useRef, useState, type ReactNode } from "react";
import { AskDialog } from "@/components/ui/ask-dialog";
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
import type { DraftForm, TaskDraft } from "../task-drafts";
import { marketName } from "../../shared/rules/class-rules";
import { shortDay } from "../../shared/components/words";
import { ruleAdvice, ruleProblems, rulesText, type Problems } from "../../shared/rules/trade-rules";
import { ChartPicker } from "./chart-picker";
import { Choice, Field, goToFirstProblem, Select } from "../../shared/components/form-field";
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
  /** A saved draft to carry on with. */
  draft?: TaskDraft;
  /** Keeps the form as a draft. Gets the draft's id, if it was one already. */
  onKeepDraft: (form: DraftForm, id?: string) => void;
  /** How many students it goes to, for the question before posting. */
  studentCount: number;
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
      <h2 className="text-[17px] font-semibold">
        {props.draft ? "Draft assignment" : "New assignment"}
      </h2>
      {library.length > 0 && !props.draft && (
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
function Body({
  cls,
  from,
  now,
  onSave,
  onCancel,
  draft: saved,
  onKeepDraft,
  studentCount,
}: FormProps) {
  const today = dateIn(now, cls.timeZone);
  const f = saved?.form;
  const [onChart, setOnChart] = useState(f ? f.onChart : !!from?.chart);
  const [chart, setChart] = useState(f ? f.chart : (from?.chart ?? null));
  const [title, setTitle] = useState(f?.title ?? from?.title ?? "");
  const [symbol, setSymbol] = useState(f?.symbol || from?.symbol || cls.markets[0] || ANY_MARKET);
  const [trades, setTrades] = useState(
    f ? f.trades : String(from && !from.chart ? from.trades : 5),
  );
  const [rules, setRules] = useState(() => f?.rules ?? rulesFormOf(from ?? cls));
  const [questions, setQuestions] = useState(f?.questions ?? from?.questions ?? cls.questions);
  // A draft's first day that has passed becomes today, so it can still be posted.
  const [firstDay, setFirstDay] = useState(f?.firstDay && f.firstDay > today ? f.firstDay : today);
  const [due, setDue] = useState(f?.due ?? "");
  const [weeks, setWeeks] = useState(f?.weeks ?? 1);
  const [tried, setTried] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const asking = useRef<HTMLDialogElement>(null);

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
  const form: DraftForm = {
    onChart,
    chart,
    title,
    symbol,
    trades,
    rules,
    questions,
    firstDay,
    due,
    weeks,
  };
  const post = () => onSave(everyWeek(draft, repeats));

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.keys(found).length === 0) asking.current?.showModal();
          else goToFirstProblem(e.currentTarget);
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
            placeholder={
              onChart ? "What would you do here?" : "Five clean trades at the London open"
            }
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
            {repeats > 1 ? `Post ${repeats} to students` : "Post to students"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onKeepDraft(form, saved?.id)}
            className="h-11"
          >
            Save as draft
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-expanded={previewing}
            onClick={() => setPreviewing((on) => !on)}
            className="h-11"
          >
            {previewing ? "Hide preview" : "Preview"}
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
        {previewing && <StudentPreview task={draft} timeZone={cls.timeZone} />}
      </form>
      {/* Outside the form: the window has a form of its own. */}
      <AskDialog
        ref={asking}
        title={
          studentCount > 0
            ? `Post to ${studentCount} ${studentCount === 1 ? "student" : "students"} in ${cls.name}?`
            : `Post it to ${cls.name}?`
        }
        text={[
          draft.startsAt > now
            ? `Students see it from ${shortDay(draft.startsAt, cls.timeZone)}.`
            : "Students see it straight away.",
          studentCount === 0 ? "Nobody has joined yet: students who join will see it." : "",
          "Once it has started it can't be taken back.",
        ]
          .filter(Boolean)
          .join(" ")}
        yes="Post it"
        no="Not yet"
        onYes={post}
      />
    </>
  );
}

/**
 * The assignment as a student reads it: what to do, where, how many trades, by
 * when, the rules and the questions. Shown while the mentor writes, so a draft can
 * be checked before anyone sees it.
 */
function StudentPreview({ task, timeZone }: { task: AssignmentDraft; timeZone: string }) {
  const rules = rulesText(task);
  return (
    <section aria-label="Preview for students" className="bg-surface-raised mt-6 rounded-2xl p-5">
      <p className="text-muted text-[12px] font-medium">What students will see</p>
      <h3 dir="auto" className="mt-2 text-[18px] font-semibold break-words">
        {task.title || "Untitled assignment"}
      </h3>
      <p className="text-muted tabular mt-1 text-[13.5px]">
        {[
          task.chart ? "One past chart" : marketName(task.symbol),
          task.chart ? null : `${task.trades || "?"} ${task.trades === 1 ? "trade" : "trades"}`,
          Number.isFinite(task.dueAt) ? `Due ${shortDay(task.dueAt, timeZone)}` : "No last day yet",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <h4 className="mt-4 text-[13px] font-semibold">The rules</h4>
      <ul className="text-muted mt-1 space-y-1 text-[13.5px]">
        {rules.length ? rules.map((line) => <li key={line}>{line}</li>) : <li>No rules</li>}
      </ul>
      {task.questions.length > 0 && (
        <>
          <h4 className="mt-4 text-[13px] font-semibold">Before each trade they answer</h4>
          <ul className="text-muted mt-1 space-y-1 text-[13.5px]">
            {task.questions.map((q) => (
              <li key={q} dir="auto">
                {q}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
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
