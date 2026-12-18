"use client";
/**
 * The Class page for mentors: a welcome first, then the dashboard, and from
 * there each class and its settings. Which of them shows comes from the web
 * address (class-places.ts). The example classes open only from "See an
 * example" and are never saved.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { emptyForm, FORM_KEY, formOf, readForm } from "../class-form";
import { addressOf, placeOf } from "../class-places";
import type { AssignmentDraft, ClassDraft, MentorClass } from "../class-rules";
import { deviceTimeZone } from "../class-time";
import { newInvite, saveClass, wordsOf } from "../class-server";
import { exampleClasses, exampleInvite } from "../example-class";
import { useInvites } from "../invites";
import { undoMove as withoutLast, type LevelMove } from "../levels";
import type { ClassGroup } from "../mentor-dashboard";
import { useClasses } from "../use-classes";
import { useLibrary } from "../use-library";
import { useMembers } from "../use-members";
import { AllClasses } from "./all-classes";
import { ClassEditor } from "./class-editor";
import { ClassHome } from "./class-home";
import { ClassTrail } from "./class-trail";
import { CopyClass } from "./copy-class";
import { JoinByLink } from "./join-by-link";
import { JoinedClasses } from "./joined-classes";
import { LibraryPage } from "./library-page";
import { MembersCard } from "./members-card";
import { PerformancePage } from "./performance-page";
import { MentorWelcome } from "./mentor-welcome";

const DASHBOARD = addressOf({ at: "dashboard", example: false });
const EXAMPLE = addressOf({ at: "dashboard", example: true });

/** For the example class, where moves are tried out and never saved. */
const moveNow = (studentId: string, to: string | null): LevelMove => ({
  studentId,
  to,
  at: Date.now(),
});

export function ClassPage() {
  const { classes, create, update, assign, cancelTask, copy, moveStudent, undoMove } = useClasses();
  const { invites, keepInvite } = useInvites();
  const { members, openIds, problem, isKnown, signedIn, look } = useMembers(classes);
  const { library, isFull, keep, remove } = useLibrary();
  const router = useRouter();
  const place = placeOf(new URLSearchParams(useSearchParams()));
  const now = useNow();
  // Moves in the example can be tried, but go when the page reloads.
  const [tried, setTried] = useState<Record<string, LevelMove[]>>({});
  const samples = useMemo(
    () =>
      now
        ? exampleClasses(now).map(({ cls, students }) => ({
            cls: { ...cls, moves: tried[cls.id] ?? cls.moves },
            students,
          }))
        : null,
    [now, tried],
  );
  const own = useMemo(
    () =>
      classes.map((cls): ClassGroup => ({
        cls,
        // Their trades for the class come with the student side.
        students: members
          .filter((m) => m.classId === cls.id && m.status === "in")
          .map(({ id, name }) => ({ id, name, trades: [] })),
      })),
    [classes, members],
  );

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

  if (place.at === "library")
    return (
      <div className="space-y-6">
        <ClassTrail back={[{ label: "Mentor dashboard", href: DASHBOARD }]} here="Library" />
        <LibraryPage library={library} classes={classes} onRemove={remove} />
      </div>
    );

  const example = "example" in place && place.example;
  const groups = example ? samples : own;
  if (groups.length === 0)
    return (
      <>
        <JoinedClasses />
        <JoinByLink />
        <MentorWelcome
          sample={samples[0]}
          now={now}
          onStart={() => router.push(addressOf({ at: "new" }))}
          onExample={() => router.push(EXAMPLE)}
        />
      </>
    );

  const open = "classId" in place ? groups.find((g) => g.cls.id === place.classId) : undefined;
  const top = { label: "Mentor dashboard", href: example ? EXAMPLE : DASHBOARD };
  if (place.at === "progress")
    return (
      <div className="space-y-6">
        <ClassTrail
          back={[
            top,
            ...(open
              ? [
                  {
                    label: open.cls.name,
                    href: addressOf({ at: "class", classId: open.cls.id, example }),
                  },
                ]
              : []),
          ]}
          here="Student progress"
        />
        <PerformancePage
          groups={groups}
          classId={open?.cls.id}
          studentId={place.student}
          now={now}
          onPick={(classId, student) =>
            router.push(addressOf({ at: "progress", classId, student, example }), { scroll: false })
          }
        />
      </div>
    );
  // An address to a class that isn't there (an old link) lands on the dashboard.
  if (!open || place.at === "dashboard")
    return (
      <div className="space-y-6">
        {!example && (
          <div>
            <JoinedClasses />
            <JoinByLink />
          </div>
        )}
        <AllClasses groups={groups} now={now} example={example} />
      </div>
    );

  const { cls, students } = open;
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
        <CopyClass
          cls={cls}
          now={now}
          onCopy={(name, firstDay) =>
            router.replace(
              addressOf({ at: "class", classId: copy(cls, name, firstDay), example: false }),
            )
          }
        />
      </div>
    );

  /**
   * The class goes to the database with its first invite, not before: one that is
   * never shared stays the mentor's own. Saved first, because an invite needs a class.
   */
  const makeInvite = async () => {
    try {
      await saveClass(cls);
      keepInvite(cls.id, await newInvite(cls.id));
      await look();
      return null;
    } catch (e) {
      return wordsOf(e);
    }
  };
  const changes = {
    onAssign: (drafts: AssignmentDraft[]) => {
      assign(cls.id, drafts);
      // The new one shows, whichever was open before.
      router.replace(classHref);
    },
    onCancelTask: (taskId: string) => cancelTask(cls.id, taskId),
    onSaveTask: isFull ? undefined : keep,
    library,
    onChangeClass: () => router.push(addressOf({ at: "settings", classId: cls.id })),
    onNewInvite: makeInvite,
    canInvite: signedIn,
    invite: invites[cls.id],
    // A mentor who isn't signed in has no students anywhere.
    studentsKnown: isKnown || !signedIn,
    joining: openIds.has(cls.id) ? (
      <MembersCard
        classId={cls.id}
        members={members.filter((m) => m.classId === cls.id)}
        problem={problem}
        onChanged={look}
      />
    ) : (
      problem && (
        <p role="alert" className="text-brand-ink text-[13.5px] font-medium">
          {problem}
        </p>
      )
    ),
  };
  const tryMoves = (moves: LevelMove[]) => setTried({ ...tried, [cls.id]: moves });
  const levelActions = example
    ? {
        onMove: (studentId: string, to: string | null) =>
          tryMoves([...cls.moves, moveNow(studentId, to)]),
        onUndoMove: (studentId: string) => tryMoves(withoutLast(cls.moves, studentId)),
      }
    : {
        onMove: (studentId: string, to: string | null) => moveStudent(cls.id, studentId, to),
        onUndoMove: (studentId: string) => undoMove(cls.id, studentId),
      };
  return (
    <div className="space-y-6">
      <ClassTrail
        back={[top]}
        here={cls.name}
        classes={groups.map((g) => g.cls)}
        openId={cls.id}
        example={example}
      />
      <ClassHome
        // So a half-filled form never follows you to another class.
        key={`${cls.id} ${place.student ?? ""} ${place.use ?? ""}`}
        cls={cls}
        students={students}
        firstStudent={place.student}
        taskId={place.task}
        use={place.use}
        now={now}
        example={example}
        {...levelActions}
        {...(example ? { invite: exampleInvite(cls.createdAt) } : changes)}
      />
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
