"use client";
/**
 * The mentor's side of the Class page. The web address says which page shows
 * (class-places.ts), and each page is one `if` below:
 *
 *   new        make a class
 *   register   who this mentor is, needed before the first invite
 *   dashboard  all classes together (also where an old or broken address lands, and
 *              the old Library page: saved assignments are on each class's Assignments tab)
 *   students   everyone in every class, as cards; with a class, that class's Students tab
 *   progress   over time, across classes; with a class, its Progress tab
 *   class      one class, on its Today tab, its Assignments tab (assignments-tab.tsx) or its
 *              Posts tab (posts-tab.tsx)
 *   settings   change a class, or copy it for a new group
 *   trade      one student's trade on its chart, on a screen of its own
 *
 * Every page inside one class has the same top (class-frame.tsx): the class name to
 * switch class, its tabs and one main button.
 *
 * The mentor's own classes live in this browser (use-classes.ts) and their students
 * in the database (use-members.ts); here the two are put together. The example
 * classes go through the same pages, but nothing done to them is ever saved.
 */
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { addressOf } from "../../shared/class-places";
import type { AssignmentDraft, Student } from "../../shared/rules/class-rules";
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
import { AssignmentsTab } from "./assignments-tab";
import { ClassFrame, type ClassTab, type NextStep } from "./class-frame";
import { draftsOf } from "../task-drafts";
import { ClassHome } from "./class-home";
import { ClassTrail } from "../../shared/components/class-trail";
import { CopyClass } from "./copy-class";
import { JoinedClasses } from "./joined-classes";
import { MembersCard } from "./members-card";
import { PerformancePage } from "./performance-page";
import { PostsTab } from "./posts-tab";
import { PhotoPrompt, PhotoSwitch } from "../../shared/components/photo-choice";
import { MentorMenu } from "./mentor-menu";
import { MentorWelcome } from "./mentor-welcome";
import { oneTrade, replayOfClassTrade } from "../../shared/results/one-trade";
import { resultR } from "../../shared/rules/trade-rules";
import { StudentsPage } from "./students-page";
import { TradePage } from "../../shared/trade-view/trade-page";
import { exampleTalk } from "../../shared/example/example-talk";
import { exampleFix } from "../../shared/example/example-fix";
import { exampleReplay } from "../../shared/example/example-replay";
import { FixPage } from "../../shared/fixes/fix-page";
import { NEW_FIX } from "../../shared/trade-view/trade-fixes";
import { useFixDrafts } from "../use-fix-draft";
import { FixEditor } from "./fix-editor";
import { RegisterPage } from "./register-page";
import type { Place } from "../../shared/class-places";
import type { JoinedClass } from "../../shared/server/joining";
import { ClassSettings, NewClass } from "./class-forms";

const DASHBOARD = addressOf({ at: "dashboard", example: false });
const EXAMPLE = addressOf({ at: "dashboard", example: true });

/** What the example's mentor already sent about this student's trades. */
const sampleRows = (student: Student) => {
  const sample = exampleFix([student]);
  return sample ? [sample.row] : [];
};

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
  const fixDrafts = useFixDrafts();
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

  if (place.at === "register") return <RegisterPage />;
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
  // Every page outside one class: the classes, every student, progress across classes.
  if (!open) {
    if (place.at === "students")
      return (
        <div className="space-y-6">
          <MentorMenu at="students" example={example} />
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
          <PerformancePage
            groups={groups}
            studentId={place.student}
            example={example}
            now={now}
            onPick={(classId, student) =>
              router.push(addressOf({ at: "progress", classId, student, example }), {
                scroll: false,
              })
            }
          />
        </div>
      );
    // The dashboard, and where an old address or a class that isn't there lands.
    return (
      <div className="space-y-6">
        <MentorMenu at="dashboard" example={example} />
        {!example && <JoinedClasses joined={joined} />}
        <AllClasses groups={groups} now={now} example={example} />
      </div>
    );
  }

  const { cls, students } = open;
  const classHref = addressOf({ at: "class", classId: cls.id, example });
  const assignmentsHref = addressOf({ at: "class", classId: cls.id, tab: "assignments", example });
  const classMembers = members.filter((m) => m.classId === cls.id);
  const waiting = classMembers.filter((m) => m.status === "waiting").length;
  const classDrafts = example ? [] : draftsOf(drafts.drafts, cls.id);
  /** The one next step the menu's card suggests, most useful first. */
  const next: NextStep | undefined = example
    ? undefined
    : classDrafts.length > 0
      ? {
          title: `${classDrafts.length} ${classDrafts.length === 1 ? "draft" : "drafts"} not posted`,
          text: "Only you can see them until you post.",
          action: "Open drafts",
          href: assignmentsHref,
        }
      : !invites[cls.id]
        ? {
            title: "Invite your students",
            text: "One link and one code. They need both to get in.",
            action: "Get the link and code",
            href: classHref,
          }
        : cls.assignments.length === 0
          ? {
              title: "Set the first assignment",
              text: "Your students see it straight away, or on the day you pick.",
              action: "New assignment",
              href: addressOf({
                at: "class",
                classId: cls.id,
                tab: "assignments",
                adding: true,
                example,
              }),
            }
          : undefined;
  /** One page inside this class, beside the class's own menu. */
  const inClass = (tab: ClassTab, page: React.ReactNode) => (
    <ClassFrame
      cls={cls}
      classes={groups.map((g) => g.cls)}
      tab={tab}
      example={example}
      // The form for a post has its own button, and a page has one main button.
      canAssign={!example && !(place.at === "class" && place.tab === "posts" && place.adding)}
      counts={{ today: waiting, assignments: classDrafts.length, students: students.length }}
      next={next}
    >
      {page}
    </ClassFrame>
  );

  if (place.at === "trade") {
    const found = oneTrade(open, place.student, place.trade, now);
    // It has a screen of its own, without the class's tabs: the chart gets the room.
    if (found && place.fix && !found.running) {
      const tradeHref = addressOf({ ...place, fix: undefined });
      const replay = example ? exampleReplay(found.trade, now) : replayOfClassTrade(found.trade);
      const sample = example ? exampleFix([found.student]) : null;
      if (replay && place.fix === NEW_FIX)
        return (
          <FixEditor
            key={found.trade.id}
            trade={found.trade}
            replay={replay}
            student={found.student}
            students={students}
            example={example}
            sampleDrawings={example ? (sample?.drawings ?? []) : undefined}
            backHref={tradeHref}
          />
        );
      if (replay && place.fix !== NEW_FIX)
        return (
          <FixPage
            key={place.fix}
            fixId={place.fix}
            viewer="mentor"
            ownTrade={(id) => (id === found.trade.id ? { replay, r: resultR(found.trade) } : null)}
            names={new Map(students.map((s) => [s.id, s.name]))}
            backHref={tradeHref}
            sample={sample ?? undefined}
          />
        );
    }
    if (found)
      return (
        <TradePage
          key={cls.id}
          found={found}
          now={now}
          example={example}
          hrefOf={(trade) => addressOf({ ...place, trade, fix: undefined })}
          talk={{ classId: cls.id, sample: example ? exampleTalk(students) : undefined }}
          fixes={{
            hrefOf: (fix) => addressOf({ ...place, fix }),
            hasDraft: fixDrafts.has(place.trade),
            sample: example ? sampleRows(found.student) : undefined,
          }}
          backHref={addressOf({
            at: "class",
            classId: cls.id,
            student: place.student,
            example,
          })}
        />
      );
    return inClass(
      "today",
      <p className="text-muted py-16 text-center text-[14px]">
        {example || isKnown
          ? "This trade isn't in the class. The student may have left, or the link is old."
          : "Loading the trade…"}
      </p>,
    );
  }
  if (place.at === "students")
    return inClass(
      "students",
      <StudentsPage
        titled={false}
        groups={[open]}
        members={example ? [] : members.filter((m) => m.classId === cls.id)}
        now={now}
        example={example}
        problem={example ? null : problem}
        onChanged={look}
      />,
    );
  if (place.at === "progress")
    return inClass(
      "progress",
      <PerformancePage
        titled={false}
        groups={groups}
        classId={cls.id}
        studentId={place.student}
        example={example}
        now={now}
        onPick={(classId, student) =>
          router.push(addressOf({ at: "progress", classId, student, example }), { scroll: false })
        }
      />,
    );
  if (place.at === "settings")
    return inClass(
      "settings",
      <div className="space-y-5">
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
      </div>,
    );
  if (place.at !== "class") return null;

  if (place.tab === "posts") {
    const posts = { at: "class", classId: cls.id, tab: "posts", example } as const;
    return inClass(
      "posts",
      isKnown || example || !signedIn ? (
        <PostsTab
          key={cls.id}
          cls={cls}
          students={students}
          now={now}
          example={example}
          isOpen={openIds.has(cls.id)}
          adding={!!place.adding}
          onNew={() => router.push(addressOf({ ...posts, adding: true }))}
          onClose={() => router.replace(addressOf(posts))}
        />
      ) : (
        <p className="text-muted text-[14px]">{problem ?? "Loading the posts..."}</p>
      ),
    );
  }

  if (place.tab === "assignments" || place.adding)
    return inClass(
      "assignments",
      <AssignmentsTab
        cls={cls}
        students={students}
        now={now}
        example={example}
        adding={!!place.adding}
        draftId={place.draft}
        use={place.use}
        library={example ? [] : library}
        drafts={example ? [] : drafts.drafts}
        onAssign={
          example
            ? undefined
            : (made: AssignmentDraft[]) => {
                assign(cls.id, made);
                // The new one shows on Today, whichever was open before.
                router.replace(classHref);
              }
        }
        onKeepDraft={drafts.keep}
        onRemoveDraft={drafts.remove}
        onCancelTask={example ? undefined : (taskId: string) => cancelTask(cls.id, taskId)}
        onRemoveSaved={remove}
        onCloseForm={() => router.replace(assignmentsHref)}
      />,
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
    onAssign: (made: AssignmentDraft[]) => {
      assign(cls.id, made);
      router.replace(classHref);
    },
    onSaveTask: isFull ? undefined : keep,
    library,
    onNewInvite: makeInvite,
    canInvite: signedIn,
    invite: invites[cls.id],
    // A mentor who isn't signed in has no students anywhere.
    studentsKnown: isKnown || !signedIn,
    // Someone waiting to be let in comes first: it was easy to miss further down.
    waiting,
    joining: openIds.has(cls.id) ? (
      <>
        <PhotoPrompt {...photo} />
        <MembersCard classId={cls.id} members={classMembers} problem={problem} onChanged={look} />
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
  return inClass(
    "today",
    <ClassHome
      key={`${cls.id} ${place.student ?? ""}`}
      cls={cls}
      students={students}
      firstStudent={place.student}
      taskId={place.task}
      now={now}
      example={example}
      {...levelActions}
      {...(example ? { invite: exampleInvite(now) } : changes)}
    />,
  );
}
