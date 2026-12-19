"use client";
/** Posts under their month, newest first, with the ways to find an old one above them. */
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { LibraryFilters } from "./library-filters";
import { byMonth, monthName, type Post } from "./post";
import type { usePosts } from "./use-posts";

export function PostLibrary({
  library,
  canSave,
  empty,
  children,
}: {
  library: ReturnType<typeof usePosts>;
  canSave: boolean;
  /** What to show when the class has no posts at all. */
  empty: ReactNode;
  /** One post. */
  children: (post: Post) => ReactNode;
}) {
  const { posts, shelves, looking, setLooking, hasMore, more, isKnown, problem } = library;
  const isEmpty = shelves.months.length === 0;
  return (
    <div className="max-w-2xl space-y-6">
      {problem && (
        <p role="alert" className="text-brand-ink text-[13.5px] font-medium">
          {problem}
        </p>
      )}
      {!isEmpty && <LibraryFilters {...{ shelves, looking, canSave }} onLook={setLooking} />}
      {!isKnown && <p className="text-muted text-[14px]">Loading the posts...</p>}
      {isKnown && isEmpty && !problem && empty}
      {isKnown && !isEmpty && posts.length === 0 && (
        <p role="status" className="text-muted py-6 text-[14.5px]">
          No post fits. Try fewer words, or show all.
        </p>
      )}
      {byMonth(posts).map(([month, some]) => (
        <section key={month} aria-label={monthName(month)} className="space-y-4">
          <h2 className="text-[15px] font-semibold">{monthName(month)}</h2>
          {some.map(children)}
        </section>
      ))}
      {hasMore && (
        <Button variant="secondary" className="h-10 px-5" onClick={() => void more()}>
          Show older posts
        </Button>
      )}
    </div>
  );
}
