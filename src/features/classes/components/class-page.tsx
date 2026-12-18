"use client";
/**
 * The Class page for mentors: a welcome first, then the form, then your classes. The
 * example class is only shown, never saved, and always carries its label.
 */
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/features/plan/use-now";
import { cn } from "@/lib/utils";
import { exampleClass } from "../example-class";
import { useClasses } from "../use-classes";
import { ClassHome } from "./class-home";
import { CreateClass } from "./create-class";
import { MentorWelcome } from "./mentor-welcome";

export function ClassPage() {
  const { classes, create, assign } = useClasses();
  const now = useNow();
  const [example, setExample] = useState(false);
  const [creating, setCreating] = useState(false);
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
      <CreateClass
        onBack={() => setCreating(false)}
        onCreate={(d) => {
          create(d);
          setCreating(false);
          setOpenId(null); // the new one is first
        }}
      />
    );

  const cls = classes.find((c) => c.id === openId) ?? classes[0];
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
      />
    </div>
  );
}
