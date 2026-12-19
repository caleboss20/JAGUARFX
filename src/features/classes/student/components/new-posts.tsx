"use client";
/** On the student's Today: posts they haven't seen yet. With nothing new it isn't there. */
import Link from "next/link";
import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { SOFT_CARD } from "../../shared/components/figures";
import { sinceText } from "../../shared/components/words";
import { EVERYTHING, type Post } from "../../shared/posts/post";
import { postsOf } from "../../shared/server/posts-server";
import { useLookAgain } from "../../shared/server/use-look-again";

const LOOK_AGAIN_MS = 60_000;
/** Someone who joins today isn't told about years of old posts. */
const NEW_FOR_MS = 14 * 86_400_000;
const SHOWN = 3;

export function NewPosts({ classId, mentorName }: { classId: string; mentorName: string }) {
  const [unseen, setUnseen] = useState<{ posts: Post[]; now: number }>({ posts: [], now: 0 });
  const look = useCallback(async () => {
    try {
      const now = Date.now();
      const posts = (await postsOf(classId, EVERYTHING)).filter(
        (p) => !p.mine.seen && now - p.showsAt < NEW_FOR_MS,
      );
      setUnseen({ posts, now });
    } catch {
      // The Posts page says what is wrong; Today stays as it is.
    }
  }, [classId]);
  useLookAgain(look, LOOK_AGAIN_MS);

  const { posts, now } = unseen;
  if (posts.length === 0) return null;
  return (
    <section className={cn(SOFT_CARD, "p-6")}>
      <h2 className="tabular text-[15px] font-semibold">
        {posts.length === 1 ? "A new post" : `${posts.length} new posts`} from{" "}
        <bdi>{mentorName}</bdi>
      </h2>
      <ul className="mt-2 space-y-1">
        {posts.slice(0, SHOWN).map((p) => (
          <li key={p.id}>
            <Link
              href={addressOf({ at: "learning", classId, tab: "posts", example: false })}
              className="hover:bg-foreground/5 -mx-2 flex items-baseline justify-between gap-4 rounded-xl px-2 py-2"
            >
              <span dir="auto" className="truncate text-[14px] font-medium">
                {p.title || p.words.split("\n")[0] || "A picture"}
              </span>
              <span className="text-muted tabular shrink-0 text-[12.5px]">
                {sinceText(p.showsAt, now)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
