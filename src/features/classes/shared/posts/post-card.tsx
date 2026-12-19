"use client";
/**
 * One post, the same for the mentor (with counts), the student (with buttons and lines) and the
 * form's preview:
 *
 *   [ topic, day ]                         [ actions ]
 *   [ flyer, or the title ]
 *   [ picture ]
 *   [ words ]
 *   [ lines to fill in ] [ buttons to tap ]
 *
 * The words come from other people. React shows them as text, so nothing in them can run.
 */
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SOFT_CARD } from "../components/figures";
import { Field } from "../components/form-field";
import { clockTime, shortDay } from "../components/words";
import { isForLater, MOST, type FlyerArt, type FlyerStyle, type Post } from "./post";
import { FlyerDrawing } from "./flyer-art";
import { PostPicture } from "./post-picture";

/** The same in light and dark: a flyer is a picture, not part of the page. */
export const FLYER_LOOKS: Record<FlyerStyle, { name: string; look: string }> = {
  amber: { name: "Amber", look: "bg-brand text-white" },
  ink: { name: "Ink", look: "bg-tint-ink text-white" },
  sky: { name: "Sky", look: "bg-tint-sky text-tint-ink" },
  violet: { name: "Violet", look: "bg-tint-violet text-tint-ink" },
};
/** Titles longer than this get smaller letters, so they still fit. */
const LONG_TITLE = 34;

function Flyer({
  style,
  art,
  title,
  by,
}: {
  style: FlyerStyle;
  art: FlyerArt | null;
  title: string;
  by: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-4 overflow-hidden rounded-2xl p-7",
        art ? "aspect-[4/3]" : "aspect-video",
        FLYER_LOOKS[style].look,
      )}
    >
      <h3
        dir="auto"
        className={cn(
          "font-display font-semibold tracking-tight text-balance [overflow-wrap:anywhere]",
          title.length > LONG_TITLE || art
            ? "text-[30px] leading-[1.06]"
            : "text-[42px] leading-[1.06]",
        )}
      >
        {title}
      </h3>
      {/* It takes the room the title leaves, so a long title never covers it. */}
      {art && <FlyerDrawing art={art} className="min-h-0 w-full flex-1" />}
      <p dir="auto" className="truncate text-[13px] font-medium">
        {by}
      </p>
    </div>
  );
}

export function PostCard({
  post,
  by,
  now,
  picture,
  actions,
  onTap,
  onFill,
  isPreview = false,
  children,
}: {
  post: Post;
  /** Whose post it is: "Kojo Asante, London Class". */
  by: string;
  now: number;
  /** The picture itself, when it isn't in the database: the preview and the example. */
  picture?: string;
  actions?: ReactNode;
  /** Left out where nobody can answer: the mentor's list. */
  onTap?: (button: number) => void;
  onFill?: (answers: string[]) => Promise<boolean>;
  /** In the mentor's form: shows the lines as text, because a form can't hold another form. */
  isPreview?: boolean;
  /** Under everything else: what the students answered. */
  children?: ReactNode;
}) {
  const { title, words, style, lines, choices, counts, mine } = post;
  return (
    <article className={cn(SOFT_CARD, "p-6 md:p-7")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-muted tabular text-[12.5px]">
          {post.topic && <bdi className="text-foreground mr-2 font-semibold">{post.topic}</bdi>}
          {isForLater(post, now) && "Shows on "}
          {shortDay(post.showsAt)}, {clockTime(post.showsAt)}
        </p>
        <div className="flex flex-wrap items-center gap-4">{actions}</div>
      </div>
      <div className="space-y-4">
        {style ? (
          <Flyer {...{ style, title, by }} art={post.art} />
        ) : (
          title && (
            <h3
              dir="auto"
              className="font-display text-[22px] leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]"
            >
              {title}
            </h3>
          )
        )}
        {post.hasPicture && (
          <PostPicture postId={post.id} alt={title || "Picture from the mentor"} given={picture} />
        )}
        {words && (
          <p
            dir="auto"
            className="text-[15px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap"
          >
            {words}
          </p>
        )}
        {lines.length > 0 &&
          (counts || isPreview ? (
            <ul className="space-y-1.5 text-[14px]">
              {lines.map((l, i) => (
                <li key={i}>
                  <bdi className="font-semibold">{l.label}</bdi>{" "}
                  <bdi className="text-muted">{l.hint}</bdi>
                </li>
              ))}
            </ul>
          ) : (
            <PageForm post={post} onFill={onFill} />
          ))}
        {choices.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {choices.map((c, i) =>
              counts ? (
                <p key={c} className="bg-foreground/5 rounded-full px-4 py-2 text-[13.5px]">
                  <bdi>{c}</bdi> <b className="tabular ml-1 font-semibold">{counts.tapped[i]}</b>
                </p>
              ) : (
                <button
                  key={c}
                  type="button"
                  dir="auto"
                  aria-pressed={mine.choice === i}
                  onClick={() => onTap?.(i)}
                  className={cn(
                    "min-h-10 rounded-full border px-4 py-1.5 text-[13.5px] font-medium transition-colors",
                    mine.choice === i
                      ? "border-foreground bg-foreground text-background"
                      : "border-border hover:bg-foreground/5",
                  )}
                >
                  {c}
                </button>
              ),
            )}
          </div>
        )}
        {children}
      </div>
    </article>
  );
}

/** The lines a student fills in. They can come back and change them: a plan grows. */
function PageForm({ post, onFill }: Pick<Parameters<typeof PostCard>[0], "post" | "onFill">) {
  const id = useId();
  const saved = post.mine.page;
  const [answers, setAnswers] = useState<string[]>(saved ?? []);
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const save = async () => {
    setState("busy");
    const isSaved = await onFill?.(post.lines.map((_, i) => answers[i] ?? ""));
    setState(isSaved ? "saved" : "idle");
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p className="text-muted text-[13px]">Your mentor can read what you write here.</p>
      {post.lines.map((l, i) => (
        <Field
          key={i}
          id={`${id}-${i}`}
          label={l.label}
          placeholder={l.hint}
          dir="auto"
          maxLength={MOST.answer}
          value={answers[i] ?? ""}
          onChange={(e) => {
            const next = [...answers];
            next[i] = e.target.value;
            setAnswers(next);
            setState("idle");
          }}
        />
      ))}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={state === "busy"} className="h-10 px-5">
          {state === "busy" ? "Saving..." : saved ? "Save changes" : "Save my page"}
        </Button>
        <span role="status" className="text-muted text-[13px]">
          {state === "saved" && "Saved. You can change it any time."}
        </span>
      </div>
    </form>
  );
}
