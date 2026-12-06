"use client";
/**
 * Story preview: click a headline and a panel opens with what the news site
 * itself shares in its public feed (headline, summary, picture), the markets
 * the story is about, and a clear button to read the full story on the
 * publisher's site.
 *
 * We never copy the full article onto Jaguar: the story belongs to its
 * publisher, and reading it there supports them.
 */
import { ArrowUpRight, Bookmark, Check, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createNote } from "@/features/notes/notes-store";
import { headlineTags, pictureSrc, timeAgo, type Headline } from "../headlines";
import { MarketIcon } from "./market-icon";
import { rowFor } from "./markets-board";

// The story open in the panel, shared by every list that can open one.
let open: Headline | null = null;
const listeners = new Set<() => void>();
export function openStory(h: Headline | null) {
  open = h;
  listeners.forEach((l) => l());
}
export function useOpenStory(): Headline | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => null,
  );
}

/** Link props for a headline: a click opens the preview; Ctrl/⌘-click still opens the site. */
export function storyLink(h: Headline) {
  return {
    href: h.url,
    target: "_blank",
    rel: "noopener noreferrer",
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      openStory(h);
    },
  };
}

export function StoryReader({
  story,
  now,
  onClose,
  onPick,
}: {
  story: Headline;
  now: number;
  onClose: () => void;
  onPick?: (id: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tags = headlineTags(story)
    .map((t) => rowFor(t))
    .filter((r) => r !== undefined);

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal aria-label={story.title}>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/30"
      />
      <aside className="bg-surface border-border animate-drawer-in absolute top-0 right-0 flex h-full w-full max-w-[620px] flex-col border-l shadow-2xl">
        <header className="border-border/70 flex items-center gap-3 border-b px-6 py-3.5">
          <span className="text-[14px] font-semibold">{story.source}</span>
          <span className="text-muted text-[13px]">{timeAgo(story.at, now)}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-foreground hover:bg-foreground/5 ml-auto grid size-9 place-items-center rounded-lg"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 pt-7 pb-10">
          <h1 className="text-[28px] leading-[1.2] font-bold tracking-tight">{story.title}</h1>
          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {tags.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onPick?.(r.id)}
                  title={`${r.name}: why is it moving?`}
                  className="border-border hover:bg-foreground/[0.04] flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-[13px] font-medium"
                >
                  <MarketIcon id={r.id} className="size-5" />
                  {r.code}
                </button>
              ))}
            </div>
          )}
          {story.image && (
            <a href={story.url} target="_blank" rel="noopener noreferrer" tabIndex={-1}>
              {/* eslint-disable-next-line @next/next/no-img-element -- the story's own picture */}
              <img
                src={pictureSrc(story.image)}
                alt=""
                referrerPolicy="no-referrer"
                className="bg-foreground/5 mt-6 aspect-[16/9] w-full rounded-xl object-cover"
              />
            </a>
          )}
          {story.summary && (
            <p className="mt-6 font-serif text-[18px] leading-[1.7]">{story.summary}</p>
          )}

          <a
            href={story.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-brand text-brand-foreground mt-7 flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold hover:opacity-90"
          >
            Read the full story on {story.source} <ArrowUpRight className="size-[18px]" />
          </a>
          <p className="text-muted mt-3 text-center text-[12.5px]">
            Opens {story.source}&apos;s website in a new tab. Jaguar stays open here.
          </p>
          <SaveToNotes key={story.url} story={story} />
        </div>
      </aside>
    </div>
  );
}

/** Keep a story: it becomes a note (title, summary, source and link). */
function SaveToNotes({ story }: { story: Headline }) {
  const [saved, setSaved] = useState(false);
  return (
    <button
      type="button"
      disabled={saved}
      onClick={() => {
        createNote({
          title: story.title,
          body: `${story.summary ?? ""}

Source: ${story.source}
${story.url}`.trim(),
          kind: "blank",
        });
        setSaved(true);
      }}
      className="border-border hover:bg-foreground/5 mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-[14px] font-semibold"
    >
      {saved ? (
        <>
          <Check className="size-4" /> Saved in your Notes
        </>
      ) : (
        <>
          <Bookmark className="size-4" /> Save to my Notes
        </>
      )}
    </button>
  );
}
