"use client";
/**
 * Creating a class, and changing one later: the same form for both, in five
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
  limitAdvice,
  LIMITS,
  type ClassDraft,
  type Problems,
} from "../class-rules";
import { allTimeZones, cityOf, WEEKDAYS } from "../class-time";
import { LANGUAGES } from "../languages";
import { ClassPreview } from "./class-preview";
import { Field, Group, Pill, Select, TextArea } from "./form-field";
import { LIFTED_CARD } from "./how-it-works";
import { inviteLength } from "./words";

/** Quick picks; any other amount can be typed. */
const BALANCES = [2_500, 5_000, 10_000, 50_000];

type PartProps = {
  form: ClassForm;
  set: (change: Partial<ClassForm>) => void;
  problems: Problems<ClassDraft>;
};

export function ClassEditor({
  title,
  intro,
  action,
  form,
  onChange,
  onSave,
  onBack,
}: {
  title: string;
  intro: string;
  /** The words on the save button. */
  action: string;
  form: ClassForm;
  onChange: (form: ClassForm) => void;
  onSave: (d: ClassDraft) => void;
  onBack: () => void;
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
      <button
        type="button"
        onClick={onBack}
        className="text-muted hover:text-foreground text-[13.5px] font-medium"
      >
        Back
      </button>
      <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight @2xl:text-[38px]">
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
              formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
            );
          }}
          className="@container space-y-5"
        >
          <AboutPart {...part} />
          <MarketsPart {...part} />
          <LimitsPart {...part} advice={limitAdvice(draft)} />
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

function LimitsPart({ form, set, problems, advice }: PartProps & { advice: string | null }) {
  const balance = draftOf(form).startingBalance;
  return (
    <Part title="Balance and limits" text="You choose them all. An empty limit means no limit.">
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
      <Field
        id="class-risk"
        label="Most to risk per trade (%)"
        inputMode="decimal"
        placeholder="No limit"
        value={form.risk}
        onChange={(e) => set({ risk: e.target.value })}
        problem={problems.maxRiskPct}
      />
      <Field
        id="class-day-loss"
        label="Most to lose in a day (%)"
        inputMode="decimal"
        placeholder="No limit"
        hint={advice ?? undefined}
        value={form.dailyLoss}
        onChange={(e) => set({ dailyLoss: e.target.value })}
        problem={problems.maxDailyLossPct}
      />
      <Field
        id="class-day-trades"
        label="Most trades in a day"
        inputMode="numeric"
        placeholder="No limit"
        value={form.tradesPerDay}
        onChange={(e) => set({ tradesPerDay: e.target.value })}
        problem={problems.maxTradesPerDay}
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

function Choice({
  on,
  title,
  text,
  onClick,
}: {
  on: boolean;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-xl border px-4 py-3 text-left transition-colors",
        on ? "border-foreground bg-surface-raised dark:bg-surface" : "border-border",
      )}
    >
      <span className="block text-[14px] font-semibold">{title}</span>
      <span className="text-muted mt-0.5 block text-[12.5px] leading-snug">{text}</span>
    </button>
  );
}
