"use client";
/**
 * Above the form for a post: templates to start from, as pictures, Jaguar's and the mentor's own.
 * Picking one fills the form and never loses what was typed: one click brings it back.
 */
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AskFirst } from "../../shared/components/ask-first";
import { isEmptyDraft, type PostDraft } from "../../shared/posts/post";
import { FlyerDrawing } from "../../shared/posts/flyer-art";
import { FLYER_LOOKS } from "../../shared/posts/post-card";
import { READY_POSTS } from "../../shared/posts/ready-posts";
import { isOnShelf, templateName } from "../post-shelf";
import { usePostShelf } from "../use-post-shelf";

const QUIET =
  "text-muted hover:text-foreground text-[13px] font-medium underline underline-offset-2 disabled:no-underline";

export function PostTemplates({
  draft,
  onUse,
}: {
  /** What is in the form now. */
  draft: PostDraft;
  onUse: (draft: PostDraft) => void;
}) {
  const { shelf, isFull, keep, remove } = usePostShelf();
  const [before, setBefore] = useState<PostDraft | null>(null);
  const [isTidying, setTidying] = useState(false);
  // Once there is something to work on, the cards make room for it.
  const [isOpen, setOpen] = useState(() => isEmptyDraft(draft));
  const use = (next: PostDraft) => {
    // Going from one untouched template to another leaves nothing worth bringing back.
    const isOwnWork = !isEmptyDraft(draft) && !isTemplate(draft, shelf);
    if (isOwnWork) setBefore(draft);
    onUse(next);
    setOpen(false);
  };
  const isKept = isOnShelf(shelf, draft);
  return (
    <section aria-label="Templates" className="space-y-5">
      {isOpen && shelf.length > 0 && (
        <div>
          <div className="mb-3 flex items-baseline gap-4">
            <h2 className="text-[15px] font-semibold">Your templates</h2>
            <button type="button" onClick={() => setTidying(!isTidying)} className={QUIET}>
              {isTidying ? "Done" : "Tidy up"}
            </button>
          </div>
          <Cards>
            {shelf.map((t) => (
              <li key={t.id}>
                <Card draft={t.draft} name={templateName(t.draft)} onPick={use} />
                {isTidying && (
                  <AskFirst
                    action="Remove"
                    title={`Remove the template "${templateName(t.draft)}"?`}
                    text="Posts you already sent stay as they are."
                    yes="Remove it"
                    no="Keep it"
                    onYes={() => remove(t.id)}
                  />
                )}
              </li>
            ))}
          </Cards>
        </div>
      )}
      {isOpen && (
        <div>
          <h2 className="mb-3 text-[15px] font-semibold">
            Jaguar&apos;s templates{" "}
            <span className="text-muted font-normal">· change anything, or write your own</span>
          </h2>
          <Cards>
            {READY_POSTS.map((r) => (
              <li key={r.name}>
                <Card draft={r.draft} name={r.name} about={r.about} onPick={use} />
              </li>
            ))}
          </Cards>
        </div>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setOpen(!isOpen)}
          className={QUIET}
        >
          {isOpen ? "Hide templates" : "Show templates"}
        </button>
        {before && (
          <button
            type="button"
            onClick={() => {
              onUse(before);
              setBefore(null);
            }}
            className={QUIET}
          >
            Bring back what I wrote
          </button>
        )}
        {!isEmptyDraft({ ...draft, picture: null }) && (
          <button
            type="button"
            disabled={isKept || isFull}
            onClick={() => keep(draft)}
            className={QUIET}
          >
            {isKept
              ? "Saved in your templates"
              : isFull
                ? "Your templates are full: remove one first"
                : "Save this as my template"}
          </button>
        )}
      </div>
    </section>
  );
}

const Cards = ({ children }: { children: ReactNode }) => (
  <ul className="grid grid-cols-2 gap-x-4 gap-y-5 @2xl:grid-cols-4 @4xl:grid-cols-5">{children}</ul>
);

/** A template as a picture of itself: its flyer, or its first words when it has none. */
function Card({
  draft,
  name,
  about,
  onPick,
}: {
  draft: PostDraft;
  name: string;
  about?: string;
  onPick: (draft: PostDraft) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(draft)}
      className="group block w-full rounded-2xl text-left"
    >
      <span
        className={cn(
          "flex aspect-[4/3] items-center overflow-hidden rounded-2xl p-3",
          draft.style ? FLYER_LOOKS[draft.style].look : "bg-surface-raised",
        )}
      >
        {draft.style && draft.art ? (
          <FlyerDrawing
            art={draft.art}
            className="w-full transition-transform duration-200 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
        ) : (
          <span
            dir="auto"
            className="font-display line-clamp-4 text-[17px] leading-tight font-semibold"
          >
            {draft.title || draft.words || name}
          </span>
        )}
      </span>
      <span dir="auto" className="mt-2 block truncate text-[13.5px] font-semibold">
        {name}
      </span>
      {about && <span className="text-muted block text-[12px] leading-snug">{about}</span>}
    </button>
  );
}

/** Exactly as a template has it: nothing was typed yet. */
const isTemplate = (draft: PostDraft, shelf: Parameters<typeof isOnShelf>[0]) =>
  isOnShelf([...shelf, ...READY_POSTS.map((r) => ({ id: r.name, draft: r.draft }))], draft);
