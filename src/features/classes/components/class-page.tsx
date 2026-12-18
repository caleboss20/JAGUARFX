"use client";
/**
 * The Class page for mentors: a welcome first, then the dashboard, and from
 * there each class and its settings. Which of them shows comes from the web
 * address (class-places.ts). The example classes are only shown, never saved,
 * and always carry their label.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { emptyForm, FORM_KEY, formOf, readForm } from "../class-form";
import { addressOf, placeOf } from "../class-places";
import type { AssignmentDraft, ClassDraft, MentorClass } from "../class-rules";
import { deviceTimeZone } from "../class-time";
import { exampleClasses } from "../example-class";
import type { ClassGroup } from "../mentor-dashboard";
import { useClasses } from "../use-classes";
import { AllClasses } from "./all-classes";
import { ClassEditor } from "./class-editor";
import { ClassHome } from "./class-home";
import { ClassTrail } from "./class-trail";
import { MentorWelcome } from "./mentor-welcome";

const DASHBOARD = addressOf({ at: "dashboard", example: false });
const EXAMPLE = addressOf({ at: "dashboard", example: true });

export function ClassPage() {
  const { classes, create, update, renewCode, assign } = useClasses();
  const router = useRouter();
  const place = placeOf(new URLSearchParams(useSearchParams()));
  const now = useNow();
  const samples = useMemo(() => (now ? exampleClasses(now) : null), [now]);
  // Nobody can join a class yet, so a mentor's own classes have no students.
  const own = useMemo(() => classes.map((cls): ClassGroup => ({ cls, students: [] })), [classes]);

  if (!samples) return null; // the saved classes and the clock arrive right after the first paint

  if (place.at === "new")
    return (
      <NewClass
        first={classes.length === 0}
        onSave={(d) =>
          // Replaced, not added: Back from the new class shouldn't return to an empty form.
          router.replace(addressOf({ at: "class", classId: create(d), example: false }))
        }
      />
    );

  const example = "example" in place && place.example;
  const groups = example ? samples : own;
  if (groups.length === 0)
    return (
      <MentorWelcome
        sample={samples[0]}
        now={now}
        onStart={() => router.push(addressOf({ at: "new" }))}
        onExample={() => router.push(EXAMPLE)}
      />
    );

  const open = "classId" in place ? groups.find((g) => g.cls.id === place.classId) : undefined;
  // An address to a class that isn't there (an old link) lands on the dashboard.
  if (!open || place.at === "dashboard")
    return (
      <div className="space-y-6">
        {example && <ExampleLabel />}
        <AllClasses groups={groups} now={now} example={example} />
      </div>
    );

  const { cls, students } = open;
  const top = { label: "Mentor dashboard", href: example ? EXAMPLE : DASHBOARD };
  const classHref = addressOf({ at: "class", classId: cls.id, example });
  if (place.at === "settings")
    return (
      <div className="space-y-5">
        <ClassTrail back={[top, { label: cls.name, href: classHref }]} here="Settings" />
        <ClassSettings
          key={cls.id}
          cls={cls}
          onSave={(d) => {
            update(cls.id, d);
            router.replace(classHref);
          }}
        />
      </div>
    );

  const changes = {
    onAssign: (d: AssignmentDraft) => assign(cls.id, d),
    onChangeClass: () => router.push(addressOf({ at: "settings", classId: cls.id })),
    onNewCode: () => renewCode(cls.id),
  };
  return (
    <div className="space-y-6">
      {example && <ExampleLabel />}
      <ClassTrail
        back={[top]}
        here={cls.name}
        classes={groups.map((g) => g.cls)}
        openId={cls.id}
        example={example}
      />
      <ClassHome
        // So a half-filled form never follows you to another class.
        key={`${cls.id} ${place.student ?? ""}`}
        cls={cls}
        students={students}
        firstStudent={place.student}
        now={now}
        {...(example ? {} : changes)}
      />
    </div>
  );
}

function ExampleLabel() {
  return (
    <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5">
      <p className="text-[13.5px]">
        <span className="font-semibold">Example.</span>{" "}
        <span className="text-muted">
          Names and trades are made up; the faces are stock photos.
        </span>
      </p>
      <ButtonLink href={DASHBOARD} variant="secondary">
        Close example
      </ButtonLink>
    </div>
  );
}

/** Its answers are saved as they are typed, so leaving the page costs nothing. */
function NewClass({ first, onSave }: { first: boolean; onSave: (d: ClassDraft) => void }) {
  const [saved, setSaved] = useLocalPref<string>(FORM_KEY, "");
  return (
    <div className="space-y-5">
      <ClassTrail
        back={[{ label: first ? "Class" : "Mentor dashboard", href: DASHBOARD }]}
        here="New class"
      />
      <ClassEditor
        title="Create your class"
        intro="Only the two names and the balance are needed. You can change everything later."
        action="Create class"
        form={readForm(saved, deviceTimeZone())}
        onChange={(form) => setSaved(JSON.stringify(form))}
        onSave={(d) => {
          setSaved(JSON.stringify(emptyForm(deviceTimeZone())));
          onSave(d);
        }}
      />
    </div>
  );
}

function ClassSettings({ cls, onSave }: { cls: MentorClass; onSave: (d: ClassDraft) => void }) {
  const [form, setForm] = useState(() => formOf(cls));
  return (
    <ClassEditor
      title="Class settings"
      intro="New rules count from your next assignment. The current one keeps its own."
      action="Save changes"
      form={form}
      onChange={setForm}
      onSave={onSave}
    />
  );
}
