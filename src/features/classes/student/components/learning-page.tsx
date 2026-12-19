"use client";
/**
 * The student's side of the Class page, in three columns:
 *
 *   [ their classes ] [ the open class (student-home.tsx) ] [ what's coming up ]
 *
 * Both outer columns can be hidden, and stay hidden on this device. Everything
 * inside takes the colour the student picked for the open class (class-look.ts).
 * With `example` it shows a made-up student from the example classes instead, and
 * nothing can be changed or left.
 */
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { readFocus, setFocus } from "@/features/challenge/focus";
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
import { addressOf } from "../../shared/class-places";
import { ANY_MARKET, type MentorClass, type Student } from "../../shared/rules/class-rules";
import { classOfJoined, studentTask } from "../student-view";
import { useJoined } from "../use-joined";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import { AskFirst } from "../../shared/components/ask-first";
import { ClassAgenda } from "./class-agenda";
import { ClassChoice } from "../../class-choice";
import { ClassTrail } from "../../shared/components/class-trail";
import { JoinByLink } from "./join-by-link";
import { MyClasses, type MyClass } from "./my-classes";
import { MyLevels } from "./my-levels";
import { PaneButton } from "../../shared/components/pane-button";
import { PhotoPrompt, PhotoSwitch } from "../../shared/components/photo-choice";
import { LookSettings } from "./look-settings";
import { StudentHome, type StudentTab } from "./student-home";
import { Opening } from "../../shared/components/opening";
import { oneTrade, replayOfClassTrade } from "../../shared/results/one-trade";
import { TradePage } from "../../shared/trade-view/trade-page";
import { exampleTalk } from "../../shared/example/example-talk";
import { STANDING_TEXT } from "../../shared/server/mentors";
import { exampleFix } from "../../shared/example/example-fix";
import { exampleReplay } from "../../shared/example/example-replay";
import { FixPage } from "../../shared/fixes/fix-page";
import { resultR } from "../../shared/rules/trade-rules";
import { MentorWrote } from "./mentor-wrote";
import { NewFixes } from "./new-fixes";
import { NewPosts } from "./new-posts";
import { ReportMentor } from "./report-mentor";

const DASHBOARD = addressOf({ at: "dashboard", example: false });

/** The example student partway through shows the most: trades to do, and a broken rule. */
const partway = (cls: MentorClass, students: Student[], now: number): Student =>
  students.find((s) => {
    const progress = studentTask(cls, s, now)?.progress;
    return progress?.standing === "look" && progress.counted > 0;
  }) ?? students[0];

/** The student's page: the class they picked, or the first one they joined. */
export function LearningPage({
  joined,
  isKnown,
  problem,
  leave,
  sharePhoto,
  myName,
  samples,
  classId,
  tab = "class",
  trade,
  fix,
  example,
  teaches,
  now,
}: ReturnType<typeof useJoined> & {
  samples: ClassGroup[];
  /** The class that is open, from the web address; the first one when it names none. */
  classId?: string;
  tab?: StudentTab;
  /** One of their own trades to show on its chart, from the web address. */
  trade?: string;
  /** A corrected chart to show, from the web address. */
  fix?: string;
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
  const top = { label: teaches ? "Classes you teach" : "Class", href: DASHBOARD };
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
  const classHref = addressOf({ at: "learning", classId: cls.id, tab: "class", example });
  const sample = example ? exampleTalk([open.me]) : undefined;
  const teacher = joined.find((c) => c.id === cls.id)?.teacher;
  const sampleFix = example ? exampleFix([open.me]) : null;
  const sampleRows = example ? (sampleFix ? [sampleFix.row] : []) : undefined;
  if (fix)
    return (
      <FixPage
        key={fix}
        fixId={fix}
        viewer="student"
        ownTrade={(id) => {
          const found = oneTrade({ cls, students: [open.me] }, open.me.id, id, now);
          if (!found || found.running) return null;
          const replay = example
            ? exampleReplay(found.trade, now)
            : replayOfClassTrade(found.trade);
          return replay && { replay, r: resultR(found.trade) };
        }}
        backHref={classHref}
        sample={sampleFix ?? undefined}
      />
    );
  if (trade) {
    // The same screen the mentor sees, with the student's own words (shared/trade-view).
    const found = oneTrade({ cls, students: [open.me] }, open.me.id, trade, now);
    if (found)
      return (
        <TradePage
          key={cls.id}
          found={found}
          now={now}
          example={example}
          viewer="student"
          talk={{ classId: cls.id, sample }}
          fixes={{
            hrefOf: (id) =>
              addressOf({ at: "learning", classId: cls.id, tab: "class", fix: id, example }),
            sample: sampleRows,
          }}
          hrefOf={(id) =>
            addressOf({ at: "learning", classId: cls.id, tab: "class", trade: id, example })
          }
          backHref={classHref}
        />
      );
  }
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
    // They came for a class: the Trade page shouldn't ask what brings them to Jaguar.
    if (readFocus() === null) setFocus("everything");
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
        {/*
          Both sides stay in view beside the open class; a long one scrolls by itself. The
          outer box is the column and the inner one sticks, so it stops at the column's end.
          Sticking the grid item itself let it slide over the row below (19 Dec 2026).
        */}
        {!listHidden && (
          <div className="min-w-0">
            <div className="@4xl:sticky @4xl:top-6 @4xl:max-h-[calc(100dvh-3rem)] @4xl:overflow-y-auto">
              <MyClasses
                mine={mine}
                openId={cls.id}
                now={now}
                example={example}
                tab={tab}
                onHide={setListHidden}
              >
                {!example && <JoinByLink />}
              </MyClasses>
            </div>
          </div>
        )}
        <StudentHome
          key={cls.id}
          {...open}
          now={now}
          tab={tab}
          showTabs={listHidden}
          example={example}
          picture={picture}
          onTrade={example || open.isWaiting ? undefined : tradeForClass}
          notice={
            <>
              {teacher === "stopped" && (
                <p role="status" className="text-brand-ink text-[14px] font-medium">
                  {STANDING_TEXT.stopped}
                </p>
              )}
              {!example && <PhotoPrompt key={cls.id} {...photo} />}
              {!open.isWaiting && !example && tab === "class" && (
                <NewPosts key={`posts ${cls.id}`} classId={cls.id} mentorName={cls.mentorName} />
              )}
              {!open.isWaiting && tab === "class" && (
                <NewFixes
                  key={`fixes ${cls.id}`}
                  classId={cls.id}
                  mentorName={cls.mentorName}
                  sample={sampleRows}
                />
              )}
              {!open.isWaiting && tab === "class" && (
                <MentorWrote
                  classId={cls.id}
                  mentorName={cls.mentorName}
                  me={open.me}
                  sample={sample}
                />
              )}
            </>
          }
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
              {teacher === "verified" && (
                <p className="text-muted mr-auto text-[13px]">{STANDING_TEXT.verified}</p>
              )}
              <PhotoSwitch {...photo} />
              <ReportMentor classId={cls.id} mentorName={cls.mentorName} />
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
          <div className={cn("min-w-0", !listHidden && "@4xl:col-span-2 @6xl:col-span-1")}>
            <div
              className={
                listHidden
                  ? "@4xl:sticky @4xl:top-6 @4xl:max-h-[calc(100dvh-3rem)] @4xl:overflow-y-auto"
                  : "@6xl:sticky @6xl:top-6 @6xl:max-h-[calc(100dvh-3rem)] @6xl:overflow-y-auto"
              }
            >
              <ClassAgenda mine={mine} now={now} example={example} onHide={setComingHidden}>
                <MyLevels open={open} now={now} />
              </ClassAgenda>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
