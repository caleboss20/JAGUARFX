"use client";
/** The questions a mentor answers once, before the first invite (register-page.tsx). */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FLAT_CARD } from "../../shared/components/figures";
import { Field, Group, Select } from "../../shared/components/form-field";
import { registerMentor, wordsOf } from "../../shared/server/class-server";
import {
  registrationProblems,
  SERVICES,
  STUDENTS,
  tidyRegistration,
  YEARS,
  type Registration,
} from "../../shared/server/mentors";

/** The same limit as in the database. */
const MOST_CHANNELS = 4;

export function RegisterForm({
  first,
  isNew,
  onSaved,
}: {
  /** The answers to start from. */
  first: Registration;
  isNew: boolean;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<Registration>(first);
  const [problems, setProblems] = useState<ReturnType<typeof registrationProblems>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** A field that is being corrected stops complaining. */
  const set = (change: Partial<Registration>) => {
    setForm({ ...form, ...change });
    setProblems(Object.fromEntries(Object.entries(problems).filter(([f]) => !(f in change))));
  };
  const submit = async () => {
    const answers = tidyRegistration(form);
    const found = registrationProblems(answers);
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    const refused = await registerMentor(answers).catch(wordsOf);
    setFailed(refused);
    if (!refused) await onSaved();
    setBusy(false);
  };
  return (
    <form
      noValidate
      className={cn(FLAT_CARD, "grid gap-x-5 gap-y-6 p-6 md:p-8 @xl:grid-cols-2")}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field
        id="mentor-name"
        label="Your name"
        hint="The name your students know you by."
        autoComplete="name"
        problem={problems.name}
        value={form.name}
        onChange={(e) => set({ name: e.target.value })}
      />
      <Field
        id="mentor-academy"
        label="Your academy or community (optional)"
        problem={problems.academy}
        value={form.academy}
        onChange={(e) => set({ academy: e.target.value })}
      />
      <Channels
        channels={form.channels}
        problem={problems.channels}
        onChange={(channels) => set({ channels })}
      />
      <Picker
        id="mentor-trading"
        label="How long have you traded?"
        choices={YEARS}
        problem={problems.trading}
        value={form.trading}
        onPick={(trading) => set({ trading })}
      />
      <Picker
        id="mentor-teaching"
        label="How long have you taught?"
        choices={YEARS}
        problem={problems.teaching}
        value={form.teaching}
        onPick={(teaching) => set({ teaching })}
      />
      <Picker
        id="mentor-students"
        label="How many students do you have now?"
        choices={STUDENTS}
        problem={problems.students}
        value={form.students}
        onPick={(students) => set({ students })}
      />
      <Field
        id="mentor-style"
        label="What do you teach?"
        placeholder="Such as liquidity and market structure"
        problem={problems.style}
        value={form.style}
        onChange={(e) => set({ style: e.target.value })}
      />
      <div className="@xl:col-span-2">
        <p className="text-muted max-w-lg text-[13px] leading-relaxed">
          New mentors are welcome, so answer as it is. Never ask a student for a password. Students
          can report a mentor, and Jaguar can stop one from teaching.
        </p>
        {failed && (
          <p role="alert" className="text-brand-ink mt-3 text-[13.5px] font-medium">
            {failed}
          </p>
        )}
        <Button type="submit" disabled={busy} className="mt-5 h-11 px-6 font-semibold">
          {busy ? "One moment..." : isNew ? "Register" : "Save"}
        </Button>
      </div>
    </form>
  );
}

/** The places where they teach. Names only: the database refuses a web address. */
function Channels({
  channels,
  problem,
  onChange,
}: {
  channels: Registration["channels"];
  problem?: string;
  onChange: (channels: Registration["channels"]) => void;
}) {
  const edit = (i: number, change: Partial<Registration["channels"][number]>) =>
    onChange(channels.map((c, j) => (j === i ? { ...c, ...change } : c)));
  return (
    <Group
      id="mentor-channels"
      label="Where do you teach or post?"
      hint="We check that one of them is yours. Only Jaguar sees them."
      problem={problem}
      className="@xl:col-span-2"
    >
      <div className="space-y-1">
        {channels.map((c, i) => (
          <div key={i} className="flex gap-2">
            <Select
              id={`channel-on-${i}`}
              label=""
              aria-label="Service"
              className="w-36 shrink-0"
              value={c.on}
              onChange={(e) => edit(i, { on: e.target.value as typeof c.on })}
            >
              {Object.entries(SERVICES).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </Select>
            <Field
              id={`channel-name-${i}`}
              label=""
              aria-label="Your name there"
              placeholder="Your name there, or paste the link"
              className="min-w-0 flex-1"
              autoComplete="off"
              spellCheck={false}
              value={c.name}
              onChange={(e) => edit(i, { name: e.target.value })}
            />
          </div>
        ))}
      </div>
      {channels.length < MOST_CHANNELS && (
        <button
          type="button"
          onClick={() => onChange([...channels, { on: "x", name: "" }])}
          className="mt-2.5 text-[13px] font-semibold underline underline-offset-2"
        >
          Add another
        </button>
      )}
    </Group>
  );
}

/** A question with a few answers, and nothing picked for them. */
function Picker<T extends string>({
  id,
  label,
  choices,
  problem,
  value,
  onPick,
}: {
  id: string;
  label: string;
  choices: Record<T, string>;
  problem?: string;
  value: T | "";
  onPick: (value: T) => void;
}) {
  return (
    <Select
      id={id}
      label={label}
      problem={problem}
      value={value}
      onChange={(e) => onPick(e.target.value as T)}
    >
      <option value="" disabled>
        Pick one
      </option>
      {Object.entries<string>(choices).map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </Select>
  );
}
