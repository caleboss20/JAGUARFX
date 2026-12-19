"use client";
/**
 * A class's Assignments tab: everything about assignments in one place (the founder,
 * 19 Dec 2026). Before, posted ones sat at the bottom of the class page, drafts at its
 * top and saved ones on a separate Library page.
 *
 *   [ the form, when "New assignment" was pressed ]
 *   Drafts           only the mentor sees them
 *   Open now / Coming up / Finished      (task-list.tsx)
 *   Saved to reuse   start a new one from any of them
 *
 * The form has its own address (&new=1, &draft=ID, &use=ID), so the browser's back
 * button closes it and a reload keeps it open.
 */
import { ButtonLink } from "@/components/ui/button";
import { addressOf } from "../../shared/class-places";
import { AskFirst } from "../../shared/components/ask-first";
import type { AssignmentDraft, MentorClass, Student } from "../../shared/rules/class-rules";
import { shortDay, taskLine } from "../../shared/components/words";
import { draftName, draftsOf, type DraftForm, type TaskDraft } from "../task-drafts";
import type { TaskTemplate } from "../task-library";
import { AssignmentForm } from "./assignment-form";
import { TaskList } from "./task-list";

const SECTION = "bg-surface rounded-2xl p-5";
const ROW =
  "bg-surface-raised flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3";

export function AssignmentsTab({
  cls,
  students,
  now,
  example,
  adding,
  draftId,
  use,
  library,
  drafts,
  onAssign,
  onKeepDraft,
  onRemoveDraft,
  onCancelTask,
  onRemoveSaved,
  onCloseForm,
}: {
  cls: MentorClass;
  students: Student[];
  now: number;
  example: boolean;
  /** The form is open. */
  adding: boolean;
  draftId?: string;
  /** A saved assignment the form starts from. */
  use?: string;
  library: TaskTemplate[];
  drafts: TaskDraft[];
  /** Left out for the example class, which can't be changed. */
  onAssign?: (made: AssignmentDraft[]) => void;
  onKeepDraft?: (classId: string, form: DraftForm, id?: string) => string;
  onRemoveDraft?: (id: string) => void;
  onCancelTask?: (taskId: string) => void;
  onRemoveSaved?: (id: string) => void;
  /** Back to the list, after a draft is kept or the form is left. */
  onCloseForm: () => void;
}) {
  const mine = draftsOf(drafts, cls.id);
  const openDraft = mine.find((d) => d.id === draftId);
  const from = library.find((t) => t.id === use);
  const formHref = (extra: { draft?: string; use?: string }) =>
    addressOf({
      at: "class",
      classId: cls.id,
      tab: "assignments",
      adding: true,
      example,
      ...extra,
    });

  if (adding && onAssign)
    return (
      <AssignmentForm
        // A different draft or starting point fills every box again.
        key={`${draftId ?? ""} ${use ?? ""}`}
        cls={cls}
        from={from}
        library={openDraft ? [] : library}
        now={now}
        draft={openDraft}
        studentCount={students.length}
        onCancel={onCloseForm}
        onKeepDraft={(form, id) => {
          onKeepDraft?.(cls.id, form, id);
          onCloseForm();
        }}
        onSave={(made) => {
          // Posted, so it is no longer a draft.
          if (openDraft) onRemoveDraft?.(openDraft.id);
          onAssign(made);
        }}
      />
    );

  const nothing = mine.length === 0 && cls.assignments.length === 0 && library.length === 0;
  return (
    <div className="space-y-5">
      {nothing && (
        <div className={SECTION}>
          <p className="text-[16px] font-semibold">No assignments yet</p>
          <p className="text-muted mt-1 max-w-md text-[13.5px] leading-relaxed">
            Set one for your students, or save a draft and post it when you&apos;re ready.
          </p>
          {onAssign && (
            <ButtonLink href={formHref({})} className="mt-4 h-10 px-5 font-semibold">
              New assignment
            </ButtonLink>
          )}
        </div>
      )}

      {mine.length > 0 && onAssign && (
        <section aria-labelledby="drafts-title" className={SECTION}>
          <h2 id="drafts-title" className="text-[15px] font-semibold">
            Drafts <span className="text-muted font-normal">· only you see them</span>
          </h2>
          <ul className="mt-3 space-y-2">
            {mine.map((d) => (
              <li key={d.id} className={ROW}>
                <div className="min-w-0">
                  <p dir="auto" className="truncate text-[14px] font-medium">
                    {draftName(d)}
                  </p>
                  <p className="text-muted text-[12.5px]">
                    Saved {shortDay(d.savedAt, cls.timeZone)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <ButtonLink href={formHref({ draft: d.id })} variant="secondary" className="h-9">
                    Open
                  </ButtonLink>
                  {onRemoveDraft && (
                    <AskFirst
                      action="Delete"
                      title={`Delete the draft "${draftName(d)}"?`}
                      text="It was never posted, so no student has seen it. This can't be undone."
                      yes="Delete it"
                      no="Keep it"
                      onYes={() => onRemoveDraft(d.id)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cls.assignments.length > 0 && (
        <TaskList
          cls={cls}
          students={students}
          now={now}
          example={example}
          onCancel={onCancelTask}
        />
      )}

      {library.length > 0 && onAssign && (
        <section aria-labelledby="saved-title" className={SECTION}>
          <h2 id="saved-title" className="text-[15px] font-semibold">
            Saved to reuse <span className="text-muted font-normal">· for any of your classes</span>
          </h2>
          <ul className="mt-3 space-y-2">
            {library.map((t) => (
              <li key={t.id} className={ROW}>
                <div className="min-w-0">
                  <p dir="auto" className="truncate text-[14px] font-medium">
                    {t.title}
                  </p>
                  <p className="text-muted tabular text-[12.5px]">{taskLine(t)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <ButtonLink href={formHref({ use: t.id })} variant="secondary" className="h-9">
                    Use here
                  </ButtonLink>
                  {onRemoveSaved && (
                    <AskFirst
                      action="Remove"
                      title={`Remove "${t.title}" from saved assignments?`}
                      text="Assignments already posted stay as they are."
                      yes="Remove it"
                      no="Keep it"
                      onYes={() => onRemoveSaved(t.id)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
