"use client";
/**
 * The calls for posts to the whole class. Who may read and post what is decided in the database
 * (migrations/20261219200000_class_posts.sql); the answers are read in posts/post.ts.
 */
import {
  endOfMonth,
  flyerName,
  pictureSource,
  readAnswers,
  readPosts,
  readShelves,
  tidyDraft,
  type Looking,
  type PostDraft,
} from "../posts/post";
import { cleanText } from "../rules/class-text";
import { call } from "./class-server";

/** The most posts the database gives for one question. */
export const POSTS_PAGE = 100;

/** The newest that fit, or those before a moment: the last one on screen. */
export async function postsOf(classId: string, looking: Looking, before?: number) {
  const ends = [looking.month ? endOfMonth(looking.month) : null, before ?? null].filter(
    (t) => t !== null,
  );
  return readPosts(
    await call("class_posts_read", {
      class: classId,
      ...(ends.length > 0 && { before: new Date(Math.min(...ends)).toISOString() }),
      find: looking.find.trim() || null,
      about: looking.topic,
      kept: looking.kept,
    }),
  );
}

export const postShelves = async (classId: string) =>
  readShelves(await call("class_posts_shelves", { class: classId }));

/** What the database answers when a post can't be kept. */
const PROBLEMS = new Map<unknown, string>([
  ["empty", "Write something, or add a picture."],
  ["text", "Some words can't be sent. Use plain text, without web addresses."],
  ["lines", "A line to fill in can't be sent. Use short, plain words."],
  ["choices", "A button can't be sent. Use short words, each one different."],
  ["picture", "That picture can't be sent. Try another one."],
  ["when", "Pick a day within the next 90 days."],
  ["today", "This class had 20 posts in a day, the most there can be. Try again tomorrow."],
  ["full", "This class's library is full."],
]);

/** Posts it; the same id twice is one post. Gives back a problem in words, or null. */
export async function sendPost(
  classId: string,
  id: string,
  draft: PostDraft,
  shows: number | null,
): Promise<string | null> {
  const { topic, style, art, ...d } = tidyDraft(draft);
  const answer = await call("class_post_add", {
    class: classId,
    post: id,
    ...d,
    style: flyerName({ style, art }),
    topic: topic || null,
    shows: shows === null ? null : new Date(shows).toISOString(),
  });
  return answer === "ok" ? null : (PROBLEMS.get(answer) ?? "That didn't work. Please try again.");
}

export const removePost = (post: string) => call("class_post_remove", { post });
export const answersTo = async (post: string) =>
  readAnswers(await call("class_post_pages", { post }));

/** Pictures never change, so each is asked for once while the page is open. */
const pictures = new Map<string, Promise<string | null>>();
export function postPictureOf(post: string): Promise<string | null> {
  const known = pictures.get(post);
  if (known) return known;
  const asked = call("class_post_picture", { post }).then(pictureSource);
  pictures.set(post, asked);
  asked.catch(() => pictures.delete(post)); // so it can be tried again
  return asked;
}

export const sawPost = (post: string) => call("class_post_saw", { post });
export const keepPost = (post: string, keep: boolean) => call("class_post_keep", { post, keep });
export const tapPost = (post: string, button: number) => call("class_post_tap", { post, button });

/** Saves the lines a student filled in. Gives back a problem in words, or null. */
export async function fillPost(post: string, answers: string[]): Promise<string | null> {
  const answer = await call("class_post_fill", { post, answers: answers.map(cleanText) });
  return answer === "ok" ? null : "That can't be saved. Use plain words, without web addresses.";
}
