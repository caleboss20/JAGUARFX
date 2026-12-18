"use client";
/**
 * The Class page for mentors: a welcome first, then the form, then your classes. The
 * example class is only shown, never saved, and always carries its label.
 */
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { emptyForm, FORM_KEY, formOf, readForm, type ClassForm } from "../class-form";
import { deviceTimeZone } from "../class-time";
import { exampleClass } from "../example-class";
import { useClasses } from "../use-classes";
import { ClassEditor } from "./class-editor";
import { ClassHome } from "./class-home";
import { MentorWelcome } from "./mentor-welcome";

export function ClassPage() {
  const { classes, create, update, renewCode, assign } = useClasses();
  const now = useNow();
  const [example, setExample] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useLocalPref<string>(FORM_KEY, "");
  const [changing, setChanging] = useState<ClassForm | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const sample = useMemo(() => (now ? exampleClass(now) : null), [now]);

  if (!sample) return null; // the saved classes and the clock arrive right after the first paint

  if (example)
    return (
      <div className="space-y-5">
        <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5">
          <p className="text-[13.5px]">
            <span className="font-semibold">Example class.</span>{" "}
            <span className="text-muted">
              Names and trades are made up; the faces are stock photos.
            </span>
          </p>
          <Button variant="secondary" onClick={() => setExample(false)}>
            Close example
          </Button>
        </div>
        <ClassHome cls={sample.cls} students={sample.students} now={now} />
      </div>
    );

  if (classes.length === 0 && !creating)
    return (
      <MentorWelcome
        sample={sample}
        now={now}
        onStart={() => setCreating(true)}
        onExample={() => setExample(true)}
      />
    );

  if (creating)
    return (
      <ClassEditor
        title="Create your class"
        intro="Only the two names and the balance are needed. You can change everything later."
        action="Create class"
        form={readForm(newForm, deviceTimeZone())}
        onChange={(form) => setNewForm(JSON.stringify(form))}
        onBack={() => setCreating(false)}
        onSave={(d) => {
          create(d);
          setNewForm(JSON.stringify(emptyForm(deviceTimeZone())));
          setCreating(false);
          setOpenId(null); // the new one is first
        }}
      />
    );

  const cls = classes.find((c) => c.id === openId) ?? classes[0];
  if (changing)
    return (
      <ClassEditor
        title="Class settings"
        intro="New limits count from your next assignment. The current one keeps its own."
        action="Save changes"
        form={changing}
        onChange={setChanging}
        onBack={() => setChanging(null)}
        onSave={(d) => {
          update(cls.id, d);
          setChanging(null);
        }}
      />
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {classes.length > 1 &&
          classes.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === cls.id}
              onClick={() => setOpenId(c.id)}
              className={cn(
                "max-w-52 truncate rounded-full px-3.5 py-1.5 text-[13px] font-medium",
                c.id === cls.id ? "bg-surface-raised" : "text-muted hover:text-foreground",
              )}
            >
              {c.name}
            </button>
          ))}
        <span className="ml-auto flex">
          <Button variant="ghost" onClick={() => setExample(true)}>
            See an example
          </Button>
          <Button variant="ghost" onClick={() => setCreating(true)}>
            New class
          </Button>
        </span>
      </div>
      {/* Keyed, so a half-filled form never follows you to another class */}
      <ClassHome
        key={cls.id}
        cls={cls}
        students={[]}
        now={now}
        onAssign={(d) => assign(cls.id, d)}
        onChangeClass={() => setChanging(formOf(cls))}
        onNewCode={() => renewCode(cls.id)}
      />
    </div>
  );
}
