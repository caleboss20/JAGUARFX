"use client";
/**
 * The library of one class as it is on screen: what somebody is looking for, the posts that fit,
 * and older ones on request. Both sides use it. With `sample` it is the example class: search
 * and buttons work, and nothing is sent or kept.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { wordsOf } from "../server/class-server";
import { POSTS_PAGE, postShelves, postsOf } from "../server/posts-server";
import { EVERYTHING, NO_SHELVES, pickPosts, shelvesOf, type Looking, type Post } from "./post";

/** Long enough to finish a word before asking the database. */
const TYPING_MS = 250;

/** Keep `sample` stable; give the component a key with the class, so a switch starts clean. */
export function usePosts(classId: string, sample?: Post[]) {
  const [looking, setLooking] = useState<Looking>(EVERYTHING);
  const [posts, setPosts] = useState<Post[]>(sample ?? []);
  const [shelves, setShelves] = useState(sample ? shelvesOf(sample) : NO_SHELVES);
  /** When the posts were read. The page may have been open for hours. */
  const [readAt, setReadAt] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isKnown, setIsKnown] = useState(!!sample);
  const [problem, setProblem] = useState<string | null>(null);
  /** Only the newest question may answer: a slow earlier one must not replace it. */
  const newest = useRef(0);
  const isExample = !!sample;

  const look = useCallback(async () => {
    if (isExample) return;
    const question = ++newest.current;
    try {
      const [found, counted] = await Promise.all([postsOf(classId, looking), postShelves(classId)]);
      if (question !== newest.current) return;
      setPosts(found);
      setReadAt(Date.now());
      setShelves(counted);
      setHasMore(found.length === POSTS_PAGE);
      setProblem(null);
    } catch (e) {
      if (question === newest.current) setProblem(wordsOf(e)); // and keep what is on screen
    }
    if (question === newest.current) setIsKnown(true);
  }, [classId, looking, isExample]);

  useEffect(() => {
    const timer = window.setTimeout(() => void look(), looking.find ? TYPING_MS : 0);
    return () => window.clearTimeout(timer);
  }, [look, looking.find]);

  const more = async () => {
    const question = ++newest.current;
    try {
      const older = await postsOf(classId, looking, posts.at(-1)?.showsAt);
      if (question !== newest.current) return;
      const known = new Set(posts.map((p) => p.id));
      setPosts([...posts, ...older.filter((p) => !known.has(p.id))]);
      setHasMore(older.length === POSTS_PAGE);
    } catch (e) {
      setProblem(wordsOf(e));
    }
  };

  /**
   * Shows a change at once, then tells the database; when that fails, the old one comes back.
   * `null` takes the post off the list.
   */
  const change = async (
    post: Post,
    edit: Partial<Post["mine"]> | null,
    tell: () => Promise<unknown>,
  ) => {
    const put = (as: Post | null) =>
      setPosts((was) => was.flatMap((p) => (p.id !== post.id ? p : (as ?? []))));
    put(edit && { ...post, mine: { ...post.mine, ...edit } });
    if (isExample) return true;
    try {
      const refused = await tell();
      if (typeof refused === "string" && refused) throw refused;
      // The number on the Saved button follows at once.
      if (edit?.kept !== undefined)
        setShelves((was) => ({ ...was, kept: was.kept + (edit.kept ? 1 : -1) }));
      return true;
    } catch (e) {
      if (edit) put(post);
      else void look();
      setProblem(typeof e === "string" ? e : wordsOf(e));
      return false;
    }
  };

  const shown = useMemo(
    () => (isExample ? pickPosts(posts, looking) : posts),
    [isExample, posts, looking],
  );
  return {
    posts: shown,
    readAt,
    shelves: isExample ? { ...shelves, kept: shelvesOf(posts).kept } : shelves,
    looking,
    setLooking,
    hasMore,
    isKnown,
    problem,
    look,
    more,
    change,
  };
}
