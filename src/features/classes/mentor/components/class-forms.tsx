"use client";
/**
 * The two places the class editor opens: making a new class, and changing one.
 * The difference is what happens to half-finished work. A new class is saved as
 * it is typed, because filling it in takes a while; a change to a class that
 * students are already in only counts once the mentor presses Save.
 */
import { useState } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { emptyForm, FORM_KEY, formOf, readForm } from "../class-form";
import { addressOf } from "../../shared/class-places";
import { type ClassDraft, type MentorClass } from "../../shared/rules/class-rules";
import { deviceTimeZone } from "../../shared/rules/class-time";
import { ClassEditor } from "./class-editor";
import { ClassTrail } from "../../shared/components/class-trail";

const DASHBOARD = addressOf({ at: "dashboard", example: false });

/** Its answers are saved as they are typed, so leaving the page costs nothing. */
export function NewClass({ first, onSave }: { first: boolean; onSave: (d: ClassDraft) => void }) {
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

/** Starts from the class as it is. Leaving without saving changes nothing. */
export function ClassSettings({
  cls,
  onSave,
}: {
  cls: MentorClass;
  onSave: (d: ClassDraft) => void;
}) {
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
