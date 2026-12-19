/** Posts of the example class, months apart, so search and "go back to" have something to find. */
import type { Post } from "../posts/post";
import { previewOf } from "../posts/post";
import { READY_POSTS } from "../posts/ready-posts";

const DAY = 86_400_000;
/** How many days ago each ready-made post was "sent", and how many students answered. */
const SENT = [
  { daysAgo: 0.1, tapped: [5] },
  { daysAgo: 34, tapped: [6, 1] },
  { daysAgo: 96, tapped: [] },
  { daysAgo: 270, tapped: [] },
];

/** For the mentor with counts; for the student without. */
export const examplePosts = (now: number, viewer: "mentor" | "student", students = 8): Post[] =>
  READY_POSTS.map(({ draft }, i) => ({
    ...previewOf(draft, now - SENT[i].daysAgo * DAY),
    id: `example-post-${i}`,
    counts:
      viewer === "mentor"
        ? { seen: students, filled: draft.lines.length > 0 ? 6 : 0, tapped: SENT[i].tapped }
        : null,
    mine: { seen: true, kept: false, choice: null, page: null },
  }));
