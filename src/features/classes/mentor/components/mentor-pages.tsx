"use client";
/**
 * The mentor's side of the Class page. The web address says which page shows
 * (class-places.ts), and each page is one `if` below:
 *
 *   new        make a class
 *   library    assignments kept to use again
 *   students   everyone in every class, as cards
 *   progress   how one student, or a whole class, does over time
 *   settings   change a class, or copy it for a new group
 *   trade      one student's trade on its chart
 *   class      one class: its assignment, who needs the mentor, who wants to join
 *   dashboard  all classes together (also where an old or broken address lands)
 *
 * The mentor's own classes live in this browser (use-classes.ts) and their students
 * in the database (use-members.ts); here the two are put together. The example
 * classes go through the same pages, but nothing done to them is ever saved.
 */
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { addressOf } from "../../shared/class-places";
import type { AssignmentDraft } from "../../shared/rules/class-rules";
import { studentsOf } from "../../shared/server/class-trades";
import { newInvite, saveClass, wordsOf } from "../../shared/server/class-server";
import { exampleInvite } from "../../shared/example/example-class";
import { useInvites } from "../../shared/server/invites";
import { undoMove as withoutLast, type LevelMove } from "../../shared/rules/levels";
import { useClasses } from "../use-classes";
import { useLibrary } from "../use-library";
import { useDrafts } from "../use-drafts";
import { useMembers } from "../use-members";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import { AllClasses } from "./all-classes";
import { ClassHome } from "./class-home";
import { ClassTrail } from "../../shared/components/class-trail";
import { CopyClass } from "./copy-class";
import { JoinedClasses } from "./joined-classes";
import { LibraryPage } from "./library-page";
import { MembersCard } from "./members-card";
import { PerformancePage } from "./performance-page";
import { PhotoPrompt, PhotoSwitch } from "../../shared/components/photo-choice";
import { MentorMenu } from "./mentor-menu";
import { MentorWelcome } from "./mentor-welcome";
import { oneTrade } from "../../shared/results/one-trade";
import { StudentsPage } from "./students-page";
import { TradePage } from "./trade-page";
import type { Place } from "../../shared/class-places";
import type { JoinedClass } from "../../shared/server/joining";
import { ClassSettings, NewClass } from "./class-forms";

const DASHBOARD = addressOf({ at: "dashboard", example: false });
const EXAMPLE = addressOf({ at: "dashboard", example: true });

/** For the example class, where moves are tried out and never saved. */
const moveNow = (studentId: string, to: string | null): LevelMove => ({
  studentId,
  to,
  at: Date.now(),
});

export function MentorPages({
  place,
  now,
  examples,
  joined,
}: {
  /** Which page, from the web address. */
  place: Exclude<Place, { at: "learning" }>;
  now: number;
  /** The made-up classes, as they are before the mentor tries anything on them. */
  examples: ClassGroup[];
  /** Classes this mentor is a student in themselves. */
  joined: JoinedClass[];
}) {
  const { classes, create, update, assign, cancelTask, copy, moveStudent, undoMove } = useClasses();
  const { invites, keepInvite } = useInvites();
  const { members, openIds, photoIds, trades, problem, isKnown, signedIn, look, sharePhoto } =
    useMembers(classes);
  const { library, isFull, keep, remove } = useLibrary();
  const drafts = useDrafts();
  const router = useRouter();
  // Moves in the example can be tried, but go when the page reloads.
  const [tried, setTried] = useState<Record<string, LevelMove[]>>({});
  const samples = useMemo(
    () =>
      examples.map(({ cls, students }) => ({
        cls: { ...cls, moves: tried[cls.id] ?? cls.moves },
        students,
      })),
    [examples, tried],
  );
  const own = useMemo(
    () =>
      classes.map((cls): ClassGroup => ({
        cls,
        students: studentsOf(cls.id, members, trades.get(cls.id) ?? []),
      })),
    [classes, members, trades],
  );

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
        <MentorMenu at="library" />
        <ClassTrail back={[{ label: "Mentor dashboard", href: DASHBOARD }]} here="Library" />
        <LibraryPage library={library} classes={classes} onRemove={remove} />
      </div>
    );

  const example = "example" in place && place.example;
  const groups = example ? samples : own;
  if (groups.length === 0)
    return (
      <div className="space-y-5">
        <ClassTrail back={[{ label: "Class", href: DASHBOARD }]} here="For mentors" />
        <MentorWelcome
          sample={samples[0]}
          now={now}
          onStart={() => router.push(addressOf({ at: "new" }))}
          onExample={() => router.push(EXAMPLE)}
        />
      </div>
    );

  const open = "classId" in place ? groups.find((g) => g.cls.id === place.classId) : undefined;
  const top = { label: "Mentor dashboard", href: example ? EXAMPLE : DASHBOARD };
  if (place.at === "students")
    return (
      <div className="space-y-6">
        <MentorMenu at="students" example={example} />
        <ClassTrail back={[top]} here="Students" />
        <StudentsPage
          groups={groups}
          members={example ? [] : members}
          now={now}
          example={example}
          problem={example ? null : problem}
          onChanged={look}
        />
      </div>
    );
  if (place.at === "progress")
    return (
      <div className="space-y-6">
        <MentorMenu at="progress" example={example} />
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
          example={example}
          now={now}
          onPick={(classId, student) =>
            router.push(addressOf({ at: "progress", classId, student, example }), { scroll: false })
          }
        />
      </div>
    );
  // An address to a class that isn't there (an old link) lands on the dashboard.
  if (!open || place.at === "dashboard" || place.at === "teach")
    return (
      <div className="space-y-6">
        <MentorMenu at="dashboard" example={example} />
        {!example && <JoinedClasses joined={joined} />}
        <AllClasses groups={groups} now={now} example={example} />
      </div>
    );

  const { cls, students } = open;
  const classHref = addressOf({ at: "class", classId: cls.id, example });
  if (place.at === "trade") {
    const found = oneTrade(open, place.student, place.trade, now);
    // It has a screen of its own, without the mentor's menu: the chart gets the room.
    if (found)
      return (
        <TradePage
          found={found}
          now={now}
          example={example}
          hrefOf={(trade) => addressOf({ ...place, trade })}
          backHref={addressOf({
            at: "class",
            classId: cls.id,
            student: place.student,
            example,
          })}
        />
      );
    return (
      <div className="space-y-6">
        <MentorMenu at="dashboard" example={example} />
        <ClassTrail back={[top, { label: cls.name, href: classHref }]} here="Trade" />
        <p className="text-muted py-16 text-center text-[14px]">
          {example || isKnown
            ? "This trade isn't in the class. The student may have left, or the link is old."
            : "Loading the trade…"}
        </p>
      </div>
    );
  }
  if (place.at === "settings")
    return (
      <div className="space-y-5">
        <MentorMenu at="dashboard" />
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
  const photo = {
    classId: cls.id,
    isShown: photoIds.has(cls.id),
    seenBy: "your students",
    onChoose: (show: boolean) => sharePhoto(cls.id, show),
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
    drafts: drafts.drafts,
    onKeepDraft: drafts.keep,
    onRemoveDraft: drafts.remove,
    onChangeClass: () => router.push(addressOf({ at: "settings", classId: cls.id })),
    onNewInvite: makeInvite,
    canInvite: signedIn,
    invite: invites[cls.id],
    // A mentor who isn't signed in has no students anywhere.
    studentsKnown: isKnown || !signedIn,
    joining: openIds.has(cls.id) ? (
      <>
        <PhotoPrompt {...photo} />
        <MembersCard
          classId={cls.id}
          members={members.filter((m) => m.classId === cls.id)}
          problem={problem}
          onChanged={look}
        />
        <PhotoSwitch {...photo} />
      </>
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
      <MentorMenu at="dashboard" example={example} />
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
