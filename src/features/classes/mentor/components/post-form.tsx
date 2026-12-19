"use client";
/**
 * Writing a post, beside what students will see. Nothing is required except that the post isn't
 * empty; buttons and lines appear when the mentor adds them.
 *
 * The words are kept in this browser while they are typed, because a reload must not lose them.
 * The picture isn't: it is too big for that, so it is picked again.
 */
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PICTURE_TYPES } from "@/features/auth/profile";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { Field, Group, Pill, TextArea } from "../../shared/components/form-field";
import { studentCount } from "../../shared/components/words";
import type { MentorClass } from "../../shared/rules/class-rules";
import { cityOf, dateIn, momentIn } from "../../shared/rules/class-time";
import { postPicture } from "../../shared/posts/picture-file";
import {
  draftProblem,
  FLYER_ARTS,
  FLYER_STYLES,
  MOST,
  MOST_DAYS_AHEAD,
  pictureSource,
  previewOf,
  readDraft,
  type PostDraft,
} from "../../shared/posts/post";
import { FLYER_LOOKS, PostCard } from "../../shared/posts/post-card";
import { wordsOf } from "../../shared/server/class-server";
import { sendPost } from "../../shared/server/posts-server";
import { artName, FlyerDrawing } from "../../shared/posts/flyer-art";
import { PostTemplates } from "./post-templates";

const DAY = 86_400_000;
/** Before most people trade, on the day they pick. */
const MORNING = "07:00";

export function PostForm({
  cls,
  by,
  now,
  studentCount: count,
  from,
  onCancel,
  onPosted,
}: {
  cls: MentorClass;
  /** Whose post it is, as students read it on a flyer. */
  by: string;
  now: number;
  studentCount: number;
  /** An old post to start from; otherwise the words that were typed last time. */
  from?: PostDraft;
  onCancel: () => void;
  onPosted: () => void;
}) {
  const [saved, setSaved] = useLocalPref<string>(`jaguar-class-post-draft-${cls.id}`, "");
  const [draft, setDraft] = useState<PostDraft>(() => from ?? readDraft(saved));
  const [isLater, setLater] = useState(false);
  const [date, setDate] = useState(() => dateIn(now + DAY, cls.timeZone));
  const [time, setTime] = useState(MORNING);
  const [state, setState] = useState<"idle" | "picture" | "busy">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  /** The same for every try, so a post sent twice by a bad connection is one post. */
  const [id] = useState(() => crypto.randomUUID());
  const pictureId = useId();

  const edit = (change: Partial<PostDraft>) => {
    const next = { ...draft, ...change };
    setDraft(next);
    setSaved(JSON.stringify({ ...next, picture: null }));
    setProblem(null);
  };
  const addPicture = async (file: File | undefined) => {
    if (!file) return;
    setState("picture");
    setProblem(null);
    try {
      const picture = await postPicture(file);
      // Not through edit(): they may have typed while the picture was being prepared.
      setDraft((was) => ({ ...was, picture }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That picture can't be used.");
    }
    setState("idle");
  };
  const post = async () => {
    const shows = isLater ? momentIn(date, time, cls.timeZone) : null;
    if (shows !== null && !(shows > Date.now() && shows < Date.now() + MOST_DAYS_AHEAD * DAY))
      return setProblem(`Pick a moment in the next ${MOST_DAYS_AHEAD} days.`);
    const wrong = draftProblem(draft);
    if (wrong) return setProblem(wrong);
    setState("busy");
    const refused = await sendPost(cls.id, id, draft, shows).catch(wordsOf);
    setState("idle");
    if (refused) return setProblem(refused);
    setSaved("");
    onPosted();
  };

  return (
    <div className="space-y-6">
      {/* Above the form, not in it: its windows hold forms of their own. A picture stays. */}
      <PostTemplates draft={draft} onUse={(d) => edit({ ...d, picture: draft.picture })} />
      <form
        noValidate
        className="grid items-start gap-6 @4xl:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void post();
        }}
        // A screenshot straight from the clipboard, wherever the cursor is in the form.
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => PICTURE_TYPES.includes(f.type));
          if (!file) return;
          e.preventDefault();
          void addPicture(file);
        }}
      >
        <div className="bg-surface space-y-6 rounded-2xl p-6">
          <Field
            id="post-title"
            label="Title"
            dir="auto"
            maxLength={MOST.title}
            value={draft.title}
            onChange={(e) => edit({ title: e.target.value })}
          />
          <TextArea
            id="post-words"
            label="Words"
            dir="auto"
            rows={8}
            maxLength={MOST.words}
            value={draft.words}
            onChange={(e) => edit({ words: e.target.value })}
          />
          <Group
            id="post-picture"
            label="Screenshot or picture"
            hint="Pick a file, or paste a screenshot with Ctrl+V. Students can open it large."
          >
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <label
                htmlFor={pictureId}
                className="border-border hover:bg-surface-raised focus-within:outline-brand inline-flex h-10 cursor-pointer items-center rounded-md border px-4 text-sm font-medium focus-within:outline-2"
              >
                {state === "picture"
                  ? "Preparing..."
                  : draft.picture
                    ? "Change the picture"
                    : "Add a picture"}
                <input
                  id={pictureId}
                  type="file"
                  accept={PICTURE_TYPES.join(",")}
                  className="sr-only"
                  onChange={(e) => {
                    void addPicture(e.target.files?.[0]);
                    e.target.value = ""; // so the same file can be picked again
                  }}
                />
              </label>
              {draft.picture && <Quiet onClick={() => edit({ picture: null })}>Take it off</Quiet>}
            </div>
          </Group>
          <Group id="post-flyer" label="Put the title on a flyer">
            <div className="mt-2 flex flex-wrap gap-2">
              <Pill on={draft.style === null} onClick={() => edit({ style: null })}>
                No flyer
              </Pill>
              {FLYER_STYLES.map((s) => (
                <Pill key={s} on={draft.style === s} onClick={() => edit({ style: s })}>
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className={cn("size-3.5 rounded-full", FLYER_LOOKS[s].look)}
                    />
                    {FLYER_LOOKS[s].name}
                  </span>
                </Pill>
              ))}
            </div>
            {draft.style && (
              <div className="mt-3 flex flex-wrap gap-2">
                {FLYER_ARTS.map((art) => (
                  <button
                    key={art}
                    type="button"
                    aria-label={`Drawing: ${artName(art)}`}
                    title={artName(art)}
                    aria-pressed={draft.art === art}
                    // A second click takes it off again.
                    onClick={() => edit({ art: draft.art === art ? null : art })}
                    className={cn(
                      "border-border hover:bg-surface-raised rounded-lg border p-1.5 transition-colors",
                      draft.art === art && "border-foreground bg-surface-raised",
                    )}
                  >
                    <FlyerDrawing art={art} className="h-10 w-[72px]" />
                  </button>
                ))}
              </div>
            )}
          </Group>
          <Group
            id="post-choices"
            label="Buttons to tap"
            hint="Students answer with one tap, such as: It has happened to me."
          >
            <div className="mt-2 space-y-2">
              {draft.choices.map((c, i) => (
                <Row key={i} onRemove={() => edit({ choices: without(draft.choices, i) })}>
                  <Box
                    label={`Button ${i + 1}`}
                    maxLength={MOST.choice}
                    value={c}
                    onType={(v) => edit({ choices: withAt(draft.choices, i, v) })}
                  />
                </Row>
              ))}
              {draft.choices.length < MOST.choices && (
                <Quiet onClick={() => edit({ choices: [...draft.choices, ""] })}>
                  Add a button
                </Quiet>
              )}
            </div>
          </Group>
          <Group
            id="post-lines"
            label="Lines to fill in"
            hint="Each student writes their own answers, and only you can read them."
          >
            <div className="mt-2 space-y-2">
              {draft.lines.map((l, i) => (
                <Row key={i} onRemove={() => edit({ lines: without(draft.lines, i) })}>
                  <Box
                    label={`Line ${i + 1}`}
                    placeholder="Risk per trade"
                    maxLength={MOST.label}
                    value={l.label}
                    onType={(v) => edit({ lines: withAt(draft.lines, i, { ...l, label: v }) })}
                  />
                  <Box
                    label={`Example for line ${i + 1}`}
                    placeholder="Example: 1%"
                    maxLength={MOST.hint}
                    value={l.hint}
                    onType={(v) => edit({ lines: withAt(draft.lines, i, { ...l, hint: v }) })}
                  />
                </Row>
              ))}
              {draft.lines.length < MOST.lines && (
                <Quiet onClick={() => edit({ lines: [...draft.lines, { label: "", hint: "" }] })}>
                  Add a line
                </Quiet>
              )}
            </div>
          </Group>
          <Field
            id="post-topic"
            label="Topic (optional)"
            hint="Your own heading, so posts like this are easy to find later."
            dir="auto"
            placeholder="Entries"
            maxLength={MOST.topic}
            value={draft.topic}
            onChange={(e) => edit({ topic: e.target.value })}
          />
          <Group id="post-when" label="When students see it">
            <div className="mt-2 flex flex-wrap gap-2">
              <Pill on={!isLater} onClick={() => setLater(false)}>
                Now
              </Pill>
              <Pill on={isLater} onClick={() => setLater(true)}>
                Later
              </Pill>
            </div>
            {isLater && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field
                  id="post-date"
                  label="Day"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
                <Field
                  id="post-time"
                  label="Time"
                  type="time"
                  hint={`${cityOf(cls.timeZone)} time`}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            )}
          </Group>
          {problem && (
            <p role="alert" className="text-brand-ink text-[13.5px] font-medium">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={state !== "idle"} className="h-11 px-6 font-semibold">
              {state === "busy"
                ? "Posting..."
                : `${isLater ? "Schedule for" : "Post to"} ${count === 0 ? "the class" : studentCount(count)}`}
            </Button>
            <Button type="button" variant="secondary" className="h-11 px-5" onClick={onCancel}>
              Close
            </Button>
          </div>
        </div>
        <div className="@4xl:sticky @4xl:top-6">
          <p className="text-muted mb-3 text-[13px]">What students see</p>
          <PostCard
            post={previewOf(draft, now)}
            by={by}
            now={now}
            picture={pictureSource(draft.picture) ?? undefined}
            isPreview
          />
        </div>
      </form>
    </div>
  );
}

const withAt = <T,>(list: T[], at: number, value: T) => list.map((v, i) => (i === at ? value : v));
const without = <T,>(list: T[], at: number) => list.filter((_, i) => i !== at);

const Row = ({ onRemove, children }: { onRemove: () => void; children: ReactNode }) => (
  <div className="flex items-center gap-3">
    <div className="flex min-w-0 flex-1 gap-2">{children}</div>
    <Quiet onClick={onRemove}>Remove</Quiet>
  </div>
);

const Box = ({
  label,
  onType,
  ...props
}: ComponentProps<"input"> & { label: string; onType: (value: string) => void }) => (
  <input
    aria-label={label}
    dir="auto"
    onChange={(e) => onType(e.target.value)}
    className="border-border bg-surface focus:border-brand h-10 w-full min-w-0 rounded-lg border px-3 text-[14px] outline-none"
    {...props}
  />
);

const Quiet = (props: ComponentProps<"button">) => (
  <button
    type="button"
    className="text-muted hover:text-foreground shrink-0 text-[13px] font-medium underline underline-offset-2"
    {...props}
  />
);
