"use client";
/**
 * The Class page, for both sides. Someone new is asked whether they learn or
 * teach. A student gets their own page (student-home.tsx). A mentor gets the
 * dashboard, and from there each class and its settings. Which of them shows
 * comes from the web address (class-places.ts). The example classes open only from "See an
 * example" and are never saved.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useNow } from "@/features/plan/use-now";
import { openClassAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import {
  classColour,
  COLOURS_KEY,
  inColour,
  pictureKey,
  readPicked,
  readPicture,
} from "../class-look";
import { emptyForm, FORM_KEY, formOf, readForm } from "../class-form";
import { addressOf, placeOf } from "../class-places";
import {
  ANY_MARKET,
  type AssignmentDraft,
  type ClassDraft,
  type MentorClass,
  type Student,
} from "../class-rules";
import { deviceTimeZone } from "../class-time";
import { studentsOf } from "../class-trades";
import { newInvite, saveClass, wordsOf } from "../class-server";
import { exampleClasses, exampleInvite } from "../example-class";
import { useInvites } from "../invites";
import { undoMove as withoutLast, type LevelMove } from "../levels";
import type { ClassGroup } from "../mentor-dashboard";
import { classOfJoined, studentTask } from "../student-view";
import { useClasses } from "../use-classes";
import { useJoined } from "../use-joined";
import { useLibrary } from "../use-library";
import { useMembers } from "../use-members";
import { AllClasses } from "./all-classes";
import { AskFirst } from "./ask-first";
import { ClassAgenda } from "./class-agenda";
import { ClassChoice } from "./class-choice";
import { ClassEditor } from "./class-editor";
import { ClassHome } from "./class-home";
import { ClassTrail } from "./class-trail";
import { CopyClass } from "./copy-class";
import { JoinByLink } from "./join-by-link";
import { JoinedClasses } from "./joined-classes";
import { LibraryPage } from "./library-page";
import { MembersCard } from "./members-card";
import { MyClasses, type MyClass } from "./my-classes";
import { MyLevels } from "./my-levels";
import { PaneButton } from "./pane-button";
import { PerformancePage } from "./performance-page";
import { PhotoPrompt, PhotoSwitch } from "./photo-choice";
import { LookSettings } from "./look-settings";
import { MentorMenu } from "./mentor-menu";
import { MentorWelcome } from "./mentor-welcome";
import { StudentsPage } from "./students-page";
import { StudentHome, type StudentTab } from "./student-home";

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
  const { members, openIds, photoIds, trades, problem, isKnown, signedIn, look, sharePhoto } =
    useMembers(classes);
  const learning = useJoined();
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
        students: studentsOf(cls.id, members, trades.get(cls.id) ?? []),
      })),
    [classes, members, trades],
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
        <MentorMenu at="library" />
        <ClassTrail back={[{ label: "Mentor dashboard", href: DASHBOARD }]} here="Library" />
        <LibraryPage library={library} classes={classes} onRemove={remove} />
      </div>
    );

  const example = "example" in place && place.example;
  const groups = example ? samples : own;
  const teaches = classes.length > 0;
  // A student with no class of their own lands on the page for students.
  if (
    place.at === "learning" ||
    (groups.length === 0 && learning.joined.length > 0 && place.at !== "teach")
  ) {
    const learn = place.at === "learning" ? place : undefined;
    return (
      <Learning
        {...learning}
        samples={samples}
        classId={learn?.classId}
        tab={learn?.tab ?? "class"}
        example={learn?.example ?? false}
        teaches={teaches}
        now={now}
      />
    );
  }
  if (groups.length === 0 && place.at !== "teach") {
    // Until the answer is here, a student would see the wrong page for a moment.
    if (!learning.isKnown && !learning.problem) return <Opening />;
    return <ClassChoice problem={learning.problem} />;
  }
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
        {!example && <JoinedClasses joined={learning.joined} />}
        <AllClasses groups={groups} now={now} example={example} />
      </div>
    );

  const { cls, students } = open;
  const classHref = addressOf({ at: "class", classId: cls.id, example });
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

const Opening = () => (
  <p role="status" className="text-muted text-[15px]">
    Opening your class...
  </p>
);

/** The example student partway through shows the most: trades to do, and a broken rule. */
const partway = (cls: MentorClass, students: Student[], now: number): Student =>
  students.find((s) => {
    const progress = studentTask(cls, s, now)?.progress;
    return progress?.standing === "look" && progress.counted > 0;
  }) ?? students[0];

/** The student's page: the class they picked, or the first one they joined. */
function Learning({
  joined,
  isKnown,
  problem,
  leave,
  sharePhoto,
  myName,
  samples,
  classId,
  tab,
  example,
  teaches,
  now,
}: ReturnType<typeof useJoined> & {
  samples: ClassGroup[];
  classId?: string;
  tab: StudentTab;
  example: boolean;
  /** They have classes of their own too, so there is a dashboard to go back to. */
  teaches: boolean;
  now: number;
}) {
  const [listHidden, setListHidden] = useLocalPref<boolean>("jaguar-class-list-hidden", false);
  const [comingHidden, setComingHidden] = useLocalPref<boolean>(
    "jaguar-class-coming-hidden",
    false,
  );
  const [savedColours, setSavedColours] = useLocalPref<string>(COLOURS_KEY, "");
  const router = useRouter();
  const picked = useMemo(() => readPicked(savedColours), [savedColours]);
  const top = { label: teaches ? "Mentor dashboard" : "Class", href: DASHBOARD };
  const mine: MyClass[] = example
    ? samples.map(({ cls, students }, i) => ({
        cls,
        colour: classColour(picked, cls.id, i),
        me: partway(cls, students, now),
        isWaiting: false,
      }))
    : joined.map((c, i) => ({
        colour: classColour(picked, c.id, i),
        cls: classOfJoined(c, "me"),
        me: { id: "me", name: myName, trades: c.trades },
        isWaiting: c.status === "waiting",
        mentorPhoto: c.mentorPhoto,
      }));
  const open = mine.find((m) => m.cls.id === classId) ?? mine[0];
  const [savedPicture] = useLocalPref<string>(pictureKey(open?.cls.id ?? ""), "");
  const picture = useMemo(() => readPicture(savedPicture), [savedPicture]);
  if (!open) return isKnown || problem ? <ClassChoice problem={problem} /> : <Opening />;
  const { cls } = open;
  const look = inColour(open.colour);
  const photo = {
    classId: cls.id,
    isShown: !example && !!joined.find((c) => c.id === cls.id)?.myPhoto,
    seenBy: "your mentor",
    onChoose: (show: boolean) => sharePhoto(cls.id, show),
  };
  /** The class's own account, on the market the assignment asks for. */
  const tradeForClass = () => {
    const symbol = studentTask(cls, open.me, now)?.task.symbol;
    openClassAccount(cls);
    router.push(symbol && symbol !== ANY_MARKET ? `/trade?symbol=${symbol}` : "/trade");
  };
  return (
    <div className="@container space-y-6">
      {(example || teaches) && (
        <ClassTrail back={[top]} here={example ? "Example student" : cls.name} />
      )}
      <div
        style={look.style}
        className={cn(
          look.className,
          "grid gap-5",
          // What's coming up gets a column of its own when there is room, or when the list is hidden.
          !listHidden && "@4xl:grid-cols-[270px_minmax(0,1fr)]",
          listHidden && !comingHidden && "@4xl:grid-cols-[minmax(0,1fr)_250px]",
          !listHidden && !comingHidden && "@6xl:grid-cols-[270px_minmax(0,1fr)_250px]",
        )}
      >
        {/* Stays in view beside the open class; a long list scrolls by itself. */}
        {!listHidden && (
          <div className="min-w-0 @4xl:sticky @4xl:top-6 @4xl:max-h-[calc(100dvh-1.5rem)] @4xl:self-start @4xl:overflow-y-auto">
            <MyClasses
              mine={mine}
              openId={cls.id}
              now={now}
              example={example}
              onHide={setListHidden}
            >
              {!example && <JoinByLink />}
            </MyClasses>
          </div>
        )}
        <StudentHome
          key={cls.id}
          {...open}
          now={now}
          tab={tab}
          example={example}
          picture={picture}
          onTrade={example || open.isWaiting ? undefined : tradeForClass}
          notice={!example && <PhotoPrompt key={cls.id} {...photo} />}
          before={
            listHidden && <PaneButton side="left" name="classes" isHidden onHide={setListHidden} />
          }
          after={
            <>
              <LookSettings
                classId={cls.id}
                colour={open.colour}
                onColour={(c) => setSavedColours(JSON.stringify({ ...picked, [cls.id]: c }))}
                picture={picture}
              />
              {comingHidden && (
                <PaneButton
                  side="right"
                  name="what's coming up"
                  isHidden
                  onHide={setComingHidden}
                />
              )}
            </>
          }
        >
          {problem && !example && (
            <p role="alert" className="text-brand-ink text-[13.5px] font-medium">
              {problem}
            </p>
          )}
          {!example && (
            <div className="border-border flex flex-wrap items-center justify-end gap-5 border-t pt-5">
              <PhotoSwitch {...photo} />
              <AskFirst
                action="Leave this class"
                title={`Leave ${cls.name}?`}
                text="You won't see this class any more. To come back you need the link and code again, and your mentor may have to let you in."
                yes="Yes, leave"
                no="Stay"
                onYes={() => leave(cls.id)}
              />
            </div>
          )}
        </StudentHome>
        {/* In its own column it follows the page down, so that side is never left empty. */}
        {!comingHidden && (
          <div
            className={cn(
              "min-w-0",
              listHidden
                ? "@4xl:sticky @4xl:top-6 @4xl:max-h-[calc(100dvh-1.5rem)] @4xl:self-start @4xl:overflow-y-auto"
                : "@4xl:col-span-2 @6xl:sticky @6xl:top-6 @6xl:col-span-1 @6xl:max-h-[calc(100dvh-1.5rem)] @6xl:self-start @6xl:overflow-y-auto",
            )}
          >
            <ClassAgenda mine={mine} now={now} example={example} onHide={setComingHidden}>
              <MyLevels open={open} now={now} />
            </ClassAgenda>
          </div>
        )}
      </div>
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
