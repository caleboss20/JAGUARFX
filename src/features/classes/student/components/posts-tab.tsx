"use client";
/** The student's library: everything their mentor posted, to read, answer, save and find again. */
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { SOFT_CARD } from "../../shared/components/figures";
import { examplePosts } from "../../shared/example/example-posts";
import type { MentorClass } from "../../shared/rules/class-rules";
import type { Post } from "../../shared/posts/post";
import { PostCard } from "../../shared/posts/post-card";
import { PostLibrary } from "../../shared/posts/post-library";
import { useOnScreen } from "../../shared/posts/use-on-screen";
import { usePosts } from "../../shared/posts/use-posts";
import { fillPost, keepPost, sawPost, tapPost } from "../../shared/server/posts-server";

export function PostsTab({
  cls,
  now,
  example,
}: {
  cls: MentorClass;
  now: number;
  example: boolean;
}) {
  const [sample] = useState(() => (example ? examplePosts(now, "student") : undefined));
  const library = usePosts(cls.id, sample);
  return (
    <PostLibrary
      library={library}
      canSave
      empty={
        <section className={cn(SOFT_CARD, "p-8")}>
          <h2 className="font-display text-[24px] font-semibold tracking-tight">No posts yet</h2>
          <p className="text-muted mt-2 max-w-md text-[14.5px] leading-relaxed">
            What <bdi>{cls.mentorName}</bdi> posts to the class stays here, and you can search all
            of it later.
          </p>
        </section>
      }
    >
      {(post) => (
        <OnePost
          key={post.id}
          post={post}
          by={`${cls.mentorName}, ${cls.name}`}
          now={Math.max(now, library.readAt)}
          change={library.change}
        />
      )}
    </PostLibrary>
  );
}

function OnePost({
  post,
  by,
  now,
  change,
}: {
  post: Post;
  by: string;
  now: number;
  change: ReturnType<typeof usePosts>["change"];
}) {
  const box = useRef<HTMLDivElement>(null);
  const { seen, kept } = post.mine;
  useOnScreen(
    box,
    seen
      ? null
      : () =>
          // Nobody needs to hear that this failed, and trying at once again would never end.
          void change(post, { seen: true }, () => sawPost(post.id).catch(() => null)),
  );
  return (
    <div ref={box}>
      <PostCard
        post={post}
        by={by}
        now={now}
        actions={
          <button
            type="button"
            aria-pressed={kept}
            onClick={() => void change(post, { kept: !kept }, () => keepPost(post.id, !kept))}
            className={cn(
              "text-[13px] font-semibold underline-offset-2",
              kept ? "text-foreground" : "text-muted hover:text-foreground underline",
            )}
          >
            {kept ? "Saved" : "Save"}
          </button>
        }
        onTap={(choice) => void change(post, { choice }, () => tapPost(post.id, choice))}
        onFill={(page) => change(post, { page }, () => fillPost(post.id, page))}
      />
    </div>
  );
}
