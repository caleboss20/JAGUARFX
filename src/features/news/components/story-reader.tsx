"use client";
/**
 * Read a story inside Jaguar: a wide panel from the right with the picture,
 * the full text (fetched from the news site by our server) and the markets
 * it's about. "Read on CNBC" opens the original any time. When a site can't
 * be read here (blocked or paywalled), the panel shows the summary and the
 * link instead.
 */
import { ArrowUpRight, Clock, RotateCw, X } from "lucide-react";
import { Suspense, use, useEffect, useState, useSyncExternalStore } from "react";
import type { Article } from "../article";
import { headlineTags, pictureSrc, timeAgo, type Headline } from "../headlines";
import { MarketIcon } from "./market-icon";
import { rowFor } from "./markets-board";

// One download per story per visit, shared by every open of the panel.
const loads = new Map<string, Promise<Article | null>>();
function loadArticle(url: string): Promise<Article | null> {
  let p = loads.get(url);
  if (!p) {
    p = fetch(`/api/news/article?u=${encodeURIComponent(url)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Article>) : null))
      .catch(() => null);
    loads.set(url, p);
  }
  return p;
}

// The story open in the reader, shared by every list that can open one.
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

/** Link props for a headline: a click opens Jaguar's reader; Ctrl/⌘-click still opens the site. */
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
  // Bumped by "Try again" to load the story afresh.
  const [attempt, setAttempt] = useState(0);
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
      <aside className="bg-surface border-border animate-drawer-in absolute top-0 right-0 flex h-full w-full max-w-[760px] flex-col border-l shadow-2xl">
        <header className="border-border/70 flex items-center gap-3 border-b px-6 py-3.5">
          <span className="text-[14px] font-semibold">{story.source}</span>
          <span className="text-muted text-[13px]">{timeAgo(story.at, now)}</span>
          <a
            href={story.url}
            target="_blank"
            rel="noopener noreferrer"
            className="border-border hover:bg-foreground/[0.04] ml-auto flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium"
          >
            Read on {story.source} <ArrowUpRight className="size-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-9 place-items-center rounded-lg"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          <article className="mx-auto max-w-[640px] px-6 pt-7 pb-12">
            <h1 className="text-[30px] leading-[1.18] font-bold tracking-tight">{story.title}</h1>
            {tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {tags.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onPick?.(r.id)}
                    className="border-border hover:bg-foreground/[0.04] flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-[13px] font-medium"
                  >
                    <MarketIcon id={r.id} className="size-5" />
                    {r.code}
                  </button>
                ))}
              </div>
            )}
            {story.image && (
              // eslint-disable-next-line @next/next/no-img-element -- the story's own picture
              <img
                src={pictureSrc(story.image)}
                alt=""
                referrerPolicy="no-referrer"
                className="bg-foreground/5 mt-6 aspect-[16/9] w-full rounded-xl object-cover"
              />
            )}
            <Suspense key={attempt} fallback={<Skeleton />}>
              <Body
                story={story}
                onRetry={() => {
                  loads.delete(story.url);
                  setAttempt((n) => n + 1);
                }}
              />
            </Suspense>
          </article>
        </div>
      </aside>
    </div>
  );
}

function Body({ story, onRetry }: { story: Headline; onRetry: () => void }) {
  const article = use(loadArticle(story.url));
  if (!article)
    return (
      <div className="mt-6">
        {story.summary && <p className="font-serif text-[18px] leading-[1.7]">{story.summary}</p>}
        <div className="bg-foreground/[0.035] mt-6 rounded-xl p-4">
          <p className="text-foreground/80 text-[14px] leading-relaxed">
            We couldn&apos;t load the full story from {story.source} right now. The site may be slow
            or may not allow it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="border-border bg-surface hover:bg-foreground/[0.04] flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium"
            >
              <RotateCw className="size-3.5" /> Try again
            </button>
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-brand text-brand-foreground flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold hover:opacity-90"
            >
              Read it on {story.source} <ArrowUpRight className="size-4" />
            </a>
          </div>
        </div>
      </div>
    );
  return (
    <>
      <p className="text-muted mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        {article.byline && <span className="text-foreground/80">By {article.byline}</span>}
        <span className="flex items-center gap-1">
          <Clock className="size-3.5" /> {article.minutes} min read
        </span>
      </p>
      <div className="mt-5 space-y-5 font-serif text-[18px] leading-[1.7]">
        {article.blocks.map((b, i) =>
          b.kind === "h" ? (
            <h2 key={i} className="pt-2 font-sans text-[21px] leading-snug font-bold">
              {b.text}
            </h2>
          ) : b.kind === "quote" ? (
            <blockquote key={i} className="border-brand text-foreground/85 border-l-4 pl-4 italic">
              {b.text}
            </blockquote>
          ) : b.kind === "li" ? (
            <p key={i} className="flex gap-3 pl-1">
              <span className="text-muted">•</span>
              <span>{b.text}</span>
            </p>
          ) : (
            <p key={i}>{b.text}</p>
          ),
        )}
      </div>
      <p className="border-border/70 text-muted mt-10 border-t pt-4 text-[13px]">
        This story belongs to {story.source}, shown here so you can read it without leaving Jaguar.{" "}
        <a
          href={story.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground font-medium hover:underline"
        >
          See the original
        </a>{" "}
        for its pictures, charts and videos.
      </p>
    </>
  );
}

function Skeleton() {
  return (
    <div className="mt-8 space-y-3" aria-label="Loading the story">
      {[100, 96, 99, 70, 0, 98, 94, 60].map((w, i) =>
        w ? (
          <div
            key={i}
            className="bg-foreground/[0.07] h-4 animate-pulse rounded"
            style={{ width: `${w}%` }}
          />
        ) : (
          <div key={i} className="h-3" />
        ),
      )}
    </div>
  );
}
