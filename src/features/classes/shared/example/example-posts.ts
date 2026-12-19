/** Posts of the example class, months apart, so search and "go back to" have something to find. */
import type { Post } from "../posts/post";
import { previewOf } from "../posts/post";
import { READY_POSTS } from "../posts/ready-posts";

const DAY = 86_400_000;
/** Which ready-made posts were "sent", how many days ago, and how many students tapped what. */
const SENT = [
  { name: "Daily motivation", daysAgo: 0.1, tapped: [5] },
  { name: "A short lesson", daysAgo: 34, tapped: [6, 1] },
  { name: "One-page trading plan", daysAgo: 96, tapped: [] },
  { name: "Before the week starts", daysAgo: 270, tapped: [] },
];

/** For the mentor with counts; for the student without. */
export const examplePosts = (now: number, viewer: "mentor" | "student", students = 8): Post[] =>
  SENT.map(({ name, daysAgo, tapped }, i) => {
    const { draft } = READY_POSTS.find((r) => r.name === name)!;
    return {
      ...previewOf(draft, now - daysAgo * DAY),
      id: `example-post-${i}`,
      counts:
        viewer === "mentor"
          ? { seen: students, filled: draft.lines.length > 0 ? 6 : 0, tapped }
          : null,
      mine: { seen: true, kept: false, choice: null, page: null },
    };
  });
