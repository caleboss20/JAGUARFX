"use client";
/**
 * Creating a class, and changing one later: the same form for both, in
 * short parts, beside the card students will see (class-preview.tsx). Only the
 * two names and the balance must be filled in. What is typed belongs to the
 * page (class-form.ts), which keeps a half-filled new class safe.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MARKETS } from "@/features/market/symbols";
import { cn } from "@/lib/utils";
import { draftOf, inviteText, type ClassForm } from "../class-form";
import {
  classProblems,
  INVITE_DAYS,
  LIMITS,
  type ClassDraft,
} from "../../shared/rules/class-rules";
import { allTimeZones, cityOf, WEEKDAYS } from "../../shared/rules/class-time";
import { LANGUAGES } from "../../shared/rules/languages";
import { ruleAdvice, type Problems } from "../../shared/rules/trade-rules";
import { ClassPreview } from "../../shared/components/class-preview";
import { Choice, Field, Group, Pill, Select, TextArea } from "../../shared/components/form-field";
import { LIFTED_CARD } from "./how-it-works";
import { LevelsEditor } from "./levels-editor";
import { QuestionList } from "./question-list";
import { RuleSwitches } from "./rule-switches";
import { inviteLength } from "../../shared/components/words";

/** Quick picks; any other amount can be typed. */
const BALANCES = [2_500, 5_000, 10_000, 50_000];

/** Every part gets the whole form, a way to change some of it, and what is wrong with it. */
type PartProps = {
  form: ClassForm;
  set: (change: Partial<ClassForm>) => void;
  problems: Problems<ClassDraft>;
};

/**
 * Problems show only after the first try to save: nobody is told off for a box they haven't
 * reached.
 */
export function ClassEditor({
  title,
  intro,
  action,
  form,
  onChange,
  onSave,
}: {
  title: string;
  intro: string;
  /** The words on the save button. */
  action: string;
  form: ClassForm;
  onChange: (form: ClassForm) => void;
  onSave: (d: ClassDraft) => void;
}) {
  const [tried, setTried] = useState(false);
  const draft = draftOf(form);
  const problems = classProblems(draft);
  const part: PartProps = {
    form,
    set: (change) => onChange({ ...form, ...change }),
    problems: tried ? problems : {},
  };

  return (
    <div className="@container mx-auto max-w-5xl py-2">
      <h1 className="font-display text-3xl font-semibold tracking-tight @2xl:text-[38px]">
        {title}
      </h1>
      <p className="text-muted mt-2 text-[15px]">{intro}</p>

      <div className="mt-7 grid items-start gap-6 @3xl:grid-cols-[1fr_320px]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (Object.keys(problems).length === 0) return onSave(draft);
            setTried(true);
            // After the problems are drawn: take the mentor to the first one.
            const formElement = e.currentTarget;
            requestAnimationFrame(() =>
              formElement
                .querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')
                ?.focus(),
            );
          }}
          className="@container space-y-5"
        >
          <AboutPart {...part} />
          <MarketsPart {...part} />
          <BalancePart {...part} />
          <RulesPart {...part} advice={ruleAdvice(draft)} />
          <LearningPart {...part} />
          <LessonsPart {...part} />
          <JoiningPart {...part} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" className="h-11 px-6 font-semibold">
              {action}
            </Button>
            {tried && Object.keys(problems).length > 0 && (
              <p role="alert" className="text-brand-ink text-[13px] font-medium">
                Some answers above need another look.
              </p>
            )}
          </div>
        </form>
        <ClassPreview draft={draft} problems={problems} />
      </div>
    </div>
  );
}

/** Anything that fills both columns of a part. */
const WIDE = "@lg:col-span-2";

function Part({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className={cn(LIFTED_CARD, "p-6")}>
      <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
      <p className="text-muted mt-0.5 text-[13.5px]">{text}</p>
      <div className="mt-5 grid gap-x-4 gap-y-5 @lg:grid-cols-2">{children}</div>
    </section>
  );
}

function AboutPart({ form, set, problems }: PartProps) {
  return (
    <Part title="About the class" text="What students read before they join.">
      <Field
        id="class-name"
        label="Class name"
        placeholder="London Session Class"
        dir="auto"
        maxLength={LIMITS.name.max}
        value={form.name}
        onChange={(e) => set({ name: e.target.value })}
        problem={problems.name}
      />
      <Field
        id="class-mentor"
        label="Your name"
        placeholder="The name your students know"
        dir="auto"
        autoComplete="name"
        maxLength={LIMITS.name.max}
        value={form.mentorName}
        onChange={(e) => set({ mentorName: e.target.value })}
        problem={problems.mentorName}
      />
      <TextArea
        id="class-about"
        label="What you teach"
        placeholder="We trade the London open with a small, fixed risk."
        rows={3}
        dir="auto"
        maxLength={LIMITS.about.max}
        hint={`Optional. ${form.about.length} of ${LIMITS.about.max} letters.`}
        value={form.about}
        onChange={(e) => set({ about: e.target.value })}
        problem={problems.about}
        className={WIDE}
      />
      <Field
        id="class-strategies"
        label="Strategies you teach"
        placeholder="London breakout, Trend pullback"
        dir="auto"
        hint="Optional, with a comma between them. Students pick one for each trade, so you can see which works for whom."
        value={form.strategies}
        onChange={(e) => set({ strategies: e.target.value })}
        problem={problems.strategies}
        className={WIDE}
      />
      <Select
        id="class-language"
        label="Language you teach in"
        value={form.language}
        onChange={(e) => set({ language: e.target.value })}
        problem={problems.language}
      >
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </Select>
    </Part>
  );
}

function MarketsPart({ form, set, problems }: PartProps) {
  const toggle = (symbol: string) =>
    set({
      markets: form.markets.includes(symbol)
        ? form.markets.filter((m) => m !== symbol)
        : [...form.markets, symbol],
    });
  return (
    <Part title="Markets you teach" text="Pick a few, or leave it on all.">
      <Group id="class-markets" label="Markets" problem={problems.markets} className={WIDE}>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Pill on={form.markets.length === 0} onClick={() => set({ markets: [] })}>
            All markets
          </Pill>
          {MARKETS.map((m) => (
            <Pill
              key={m.symbol}
              on={form.markets.includes(m.symbol)}
              onClick={() => toggle(m.symbol)}
            >
              {m.displayName}
            </Pill>
          ))}
        </div>
      </Group>
    </Part>
  );
}

function BalancePart({ form, set, problems }: PartProps) {
  const balance = draftOf(form).startingBalance;
  return (
    <Part title="Balance" text="What each student starts with. Any amount you want.">
      <Field
        id="class-balance"
        label="Starting balance ($)"
        hint="Paper money only."
        inputMode="decimal"
        placeholder="2,500"
        value={form.balance}
        onChange={(e) => set({ balance: e.target.value })}
        problem={problems.startingBalance}
      />
      <div className="flex flex-wrap content-start gap-1.5 @lg:mt-7">
        {BALANCES.map((b) => (
          <Pill key={b} on={balance === b} onClick={() => set({ balance: String(b) })}>
            ${b.toLocaleString("en-US")}
          </Pill>
        ))}
      </div>
    </Part>
  );
}

function RulesPart({ form, set, problems, advice }: PartProps & { advice: string[] }) {
  return (
    <Part
      title="Trade rules"
      text="Switch on the ones you want and set your own numbers. For each one, choose what happens when a student breaks it."
    >
      <div className={WIDE}>
        <RuleSwitches
          idPrefix="class"
          rules={form.rules}
          onChange={(rules) => set({ rules })}
          timeZone={form.timeZone}
          problems={problems}
          advice={advice}
        />
      </div>
    </Part>
  );
}

/** How students are coached: what they answer before a trade, and how they move up. */
function LearningPart({ form, set, problems }: PartProps) {
  return (
    <Part
      title="Checklist and levels"
      text="Both optional. A checklist shows how a student thinks; levels give them a path."
    >
      <QuestionList
        idPrefix="class"
        questions={form.questions}
        onChange={(questions) => set({ questions })}
        problem={problems.questions}
        className={WIDE}
      />
      <LevelsEditor
        levels={form.levels}
        onChange={(levels) => set({ levels })}
        timeZone={form.timeZone}
        problem={problems.levels}
        className={WIDE}
      />
    </Part>
  );
}

function LessonsPart({ form, set, problems }: PartProps) {
  const { lessons } = form;
  const zones = useMemo(() => zonesByRegion(form.timeZone), [form.timeZone]);
  const toggle = (day: number) =>
    set({
      lessons: {
        ...lessons,
        days: lessons.days.includes(day)
          ? lessons.days.filter((d) => d !== day)
          : [...lessons.days, day],
      },
    });
  return (
    <Part title="Lessons and time zone" text="Students see lesson times on their own clock.">
      <Group
        id="class-days"
        label="Lesson days"
        hint="Optional. Leave them off if you have no fixed days."
        className={WIDE}
      >
        <div className="mt-2 flex flex-wrap gap-1.5">
          {WEEKDAYS.map((name, day) => (
            <Pill
              key={name}
              on={lessons.days.includes(day)}
              aria-label={name}
              onClick={() => toggle(day)}
            >
              {name.slice(0, 3)}
            </Pill>
          ))}
        </div>
      </Group>
      {lessons.days.length > 0 && (
        <Field
          id="class-time"
          label="Lessons start at"
          type="time"
          value={lessons.time}
          onChange={(e) => set({ lessons: { ...lessons, time: e.target.value } })}
          problem={problems.lessons}
        />
      )}
      <Select
        id="class-zone"
        label="Your time zone"
        hint="Trading days and last days end at midnight here."
        value={form.timeZone}
        onChange={(e) => set({ timeZone: e.target.value })}
        problem={problems.timeZone}
      >
        {zones.map(([region, list]) => (
          <optgroup key={region} label={region}>
            {list.map((zone) => (
              <option key={zone} value={zone}>
                {cityOf(zone)}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </Part>
  );
}

/** "Africa" with its cities, "America" with its cities... */
function zonesByRegion(current: string): [string, string[]][] {
  const regions = new Map<string, string[]>();
  for (const zone of allTimeZones(current)) {
    const region = zone.includes("/") ? zone.split("/")[0] : "Other";
    regions.set(region, [...(regions.get(region) ?? []), zone]);
  }
  return [...regions];
}

function JoiningPart({ form, set, problems }: PartProps) {
  return (
    <Part title="Who can join" text="These keep strangers out if your invite link gets around.">
      <Group id="class-approve" label="When someone opens your link" className={WIDE}>
        <div className="mt-2 grid gap-2 @lg:grid-cols-2">
          <Choice
            on={form.approveStudents}
            onClick={() => set({ approveStudents: true })}
            title="I approve them first"
            text="Safer. Nobody is in until you say yes."
          />
          <Choice
            on={!form.approveStudents}
            onClick={() => set({ approveStudents: false })}
            title="They join right away"
            text="Quicker, but anyone with the link gets in."
          />
        </div>
      </Group>
      <Field
        id="class-students"
        label="Most students"
        inputMode="numeric"
        hint={`Up to ${LIMITS.students.max}.`}
        value={form.maxStudents}
        onChange={(e) => set({ maxStudents: e.target.value })}
        problem={problems.maxStudents}
      />
      <Select
        id="class-invite-days"
        label="The invite link works for"
        hint="You can make a new one at any time."
        value={form.inviteDays}
        onChange={(e) => set({ inviteDays: e.target.value })}
        problem={problems.inviteDays}
      >
        {INVITE_DAYS.map((days) => (
          <option key={inviteText(days)} value={inviteText(days)}>
            {inviteLength(days)}
          </option>
        ))}
      </Select>
    </Part>
  );
}
