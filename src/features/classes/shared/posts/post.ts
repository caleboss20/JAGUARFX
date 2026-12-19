/**
 * What a mentor posts to the whole class. A post has no fixed kind: it is made of blocks the
 * mentor mixes (a title, words, a flyer or a picture, buttons to tap, lines to fill in), and
 * any one of them is enough. Old posts are a library to search, not a chat to scroll.
 *
 * Here: reading the database's answers safely, checking a post before it is sent, and finding
 * posts. No screen and no network. The calls are in posts-server.ts; the database checks
 * everything again (migrations/20261219200000_class_posts.sql).
 */
import { asList, asRecord, asValues, parseStored } from "@/lib/stored";
import { cleanText, hasLink } from "../rules/class-text";
import { cleanWords } from "../server/talk";

/** The colours of a flyer Jaguar draws. */
export const FLYER_STYLES = ["amber", "ink", "sky", "violet"] as const;
export type FlyerStyle = (typeof FLYER_STYLES)[number];

/** The drawings a flyer can have (flyer-art.tsx). */
export const FLYER_ARTS = [
  "climb",
  "range",
  "close",
  "cover",
  "pause",
  "risk",
  "news",
  "review",
  "page",
  "paths",
] as const;
export type FlyerArt = (typeof FLYER_ARTS)[number];

/**
 * The database keeps a flyer as one short name: its colour, then its drawing ("amberrange"). So
 * a new drawing needs no change there, and one this version doesn't know is simply left out.
 */
export const flyerName = ({ style, art }: Pick<PostDraft, "style" | "art">) =>
  style && style + (art ?? "");
export function readFlyer(name: unknown): Pick<PostDraft, "style" | "art"> {
  const style = FLYER_STYLES.find((s) => typeof name === "string" && name.startsWith(s)) ?? null;
  const art = FLYER_ARTS.find((a) => style && name === style + a) ?? null;
  return { style, art };
}

/** One line to fill in: "Risk per trade", and an example to help. */
export type PostLine = { label: string; hint: string };

/** What the mentor writes. */
export type PostDraft = {
  title: string;
  words: string;
  topic: string;
  style: FlyerStyle | null;
  /** The drawing on the flyer. */
  art: FlyerArt | null;
  lines: PostLine[];
  choices: string[];
  /** A small JPEG or WebP, as base64 (picture-file.ts). */
  picture: string | null;
};
export const EMPTY_DRAFT: PostDraft = {
  title: "",
  words: "",
  topic: "",
  style: null,
  art: null,
  lines: [],
  choices: [],
  picture: null,
};

export type Post = Omit<PostDraft, "picture" | "topic"> & {
  id: string;
  topic: string | null;
  hasPicture: boolean;
  showsAt: number;
  /** For the mentor only: how many saw it, filled it in, and tapped each button. */
  counts: { seen: number; filled: number; tapped: number[] } | null;
  /** This student's own. */
  mine: { seen: boolean; kept: boolean; choice: number | null; page: string[] | null };
};

/** The same limits as in the database. */
export const MOST = {
  title: 80,
  words: 2000,
  topic: 30,
  lines: 12,
  label: 60,
  hint: 120,
  choices: 4,
  choice: 40,
  answer: 300,
} as const;
/** How far ahead a post can be written. */
export const MOST_DAYS_AHEAD = 90;

// ------------------------------------------------------------------ reading --

const textOf = (v: unknown) => (typeof v === "string" ? v : "");
const countOf = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const textsOf = (v: unknown) => asValues(v).filter((t): t is string => typeof t === "string");

/** One row of class_posts_read, or null when it makes no sense. */
function readPost(r: Record<string, unknown>): Post | null {
  const showsAt = Date.parse(String(r.shows_at));
  if (typeof r.id !== "string" || !Number.isFinite(showsAt)) return null;
  const choices = textsOf(r.choices);
  const choice = r.my_choice;
  return {
    id: r.id,
    title: textOf(r.title),
    words: textOf(r.words),
    topic: textOf(r.topic) || null,
    ...readFlyer(r.style),
    lines: asList<Record<string, unknown>>(r.lines).map((l) => ({
      label: textOf(l.label),
      hint: textOf(l.hint),
    })),
    choices,
    hasPicture: r.has_picture === true,
    showsAt,
    counts:
      r.seen === null || r.seen === undefined
        ? null
        : {
            seen: countOf(r.seen),
            filled: countOf(r.filled),
            tapped: choices.map((_, i) => countOf(asValues(r.tapped)[i])),
          },
    mine: {
      seen: typeof r.my_seen_at === "string",
      kept: typeof r.my_kept_at === "string",
      choice: typeof choice === "number" && choice in choices ? choice : null,
      page: Array.isArray(r.my_page) ? r.my_page.map(textOf) : null,
    },
  };
}

export const readPosts = (rows: unknown): Post[] =>
  asList<Record<string, unknown>>(rows).flatMap((r) => readPost(r) ?? []);

/** The shelves of the library: how many posts in each month and topic, and how many are saved. */
export type Shelves = { months: [string, number][]; topics: [string, number][]; kept: number };
export const NO_SHELVES: Shelves = { months: [], topics: [], kept: 0 };

export function readShelves(value: unknown): Shelves {
  const v = asRecord<Record<string, unknown>>(value);
  if (!v) return NO_SHELVES;
  const pairs = (of: unknown) =>
    Object.entries(asRecord<Record<string, unknown>>(of) ?? {}).map(
      ([name, n]): [string, number] => [name, countOf(n)],
    );
  return {
    // The newest month first.
    months: pairs(v.months)
      .filter(([m]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m))
      .sort(([a], [b]) => b.localeCompare(a)),
    topics: pairs(v.topics).sort(([a], [b]) => a.localeCompare(b)),
    kept: countOf(v.kept),
  };
}

/** What one student tapped and filled in, as the mentor sees it. */
export type PostAnswer = { student: string; choice: number | null; page: string[] | null };
export const readAnswers = (rows: unknown): PostAnswer[] =>
  asList<Record<string, unknown>>(rows).flatMap((r) =>
    typeof r.student === "string"
      ? [
          {
            student: r.student,
            choice: typeof r.choice === "number" ? r.choice : null,
            page: Array.isArray(r.filled) ? r.filled.map(textOf) : null,
          },
        ]
      : [],
  );

/** Room for a clock that is a little behind the database's. */
const CLOCK_ROOM_MS = 60_000;
/** Written for a later day: students don't see it yet. */
export const isForLater = (post: Post, now: number) => post.showsAt > now + CLOCK_ROOM_MS;

// ------------------------------------------------------------------ finding --

/** What somebody is looking for. Everything set has to fit. */
export type Looking = {
  find: string;
  /** "2026-03": this month and older. */
  month: string | null;
  topic: string | null;
  kept: boolean;
};
export const EVERYTHING: Looking = { find: "", month: null, topic: null, kept: false };

/** Months are in UTC, as the database counts them, so a shelf and its posts always agree. */
export const monthOf = (t: number) => new Date(t).toISOString().slice(0, 7);

/** The first moment after a month: posts before it are that month's and older. */
export function endOfMonth(month: string): number {
  const [year, number] = month.split("-").map(Number);
  return Date.UTC(year, number, 1); // months count from 0 here, so this is the next one
}

/** "March 2026" */
export const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** Posts under their month, both in the order they came. */
export function byMonth(posts: Post[]): [string, Post[]][] {
  const months = new Map<string, Post[]>();
  for (const p of posts) {
    const month = monthOf(p.showsAt);
    months.set(month, [...(months.get(month) ?? []), p]);
  }
  return [...months];
}

/** For the made-up class, which has no database: the same questions, answered here. */
export function pickPosts(posts: Post[], { find, month, topic, kept }: Looking): Post[] {
  const asked = find.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return posts.filter((p) => {
    const words = `${p.title} ${p.words} ${p.topic ?? ""}`.toLowerCase().match(/[\p{L}\p{N}]+/gu);
    return (
      asked.every((a) => words?.some((w) => w.startsWith(a))) &&
      (!month || p.showsAt < endOfMonth(month)) &&
      (!topic || p.topic === topic) &&
      (!kept || p.mine.kept)
    );
  });
}

export function shelvesOf(posts: Post[]): Shelves {
  const count = (names: (string | null)[]) => {
    const n: Record<string, number> = {};
    for (const name of names) if (name) n[name] = (n[name] ?? 0) + 1;
    return n;
  };
  return readShelves({
    months: count(posts.map((p) => monthOf(p.showsAt))),
    topics: count(posts.map((p) => p.topic)),
    kept: posts.filter((p) => p.mine.kept).length,
  });
}

// ------------------------------------------------------------------ writing --

/** Tidied as it will be sent: empty lines and buttons go. */
export const tidyDraft = (d: PostDraft): PostDraft => ({
  ...d,
  title: cleanText(d.title),
  words: cleanWords(d.words),
  topic: cleanText(d.topic),
  art: d.style && d.art,
  lines: d.lines
    .map((l) => ({ label: cleanText(l.label), hint: cleanText(l.hint) }))
    .filter((l) => l.label),
  choices: d.choices.map(cleanText).filter(Boolean),
});

/** A half-written post from this browser. */
export const readDraft = (saved: string): PostDraft => draftFrom(parseStored<object>(saved, {}));

/** A post as it was saved. Anything odd in it becomes empty, never a crash. */
export function draftFrom(value: unknown): PostDraft {
  const d = asRecord<Record<string, unknown>>(value) ?? {};
  return {
    title: textOf(d.title),
    words: textOf(d.words),
    topic: textOf(d.topic),
    style: FLYER_STYLES.find((s) => s === d.style) ?? null,
    art: FLYER_ARTS.find((a) => a === d.art) ?? null,
    lines: asList<Record<string, unknown>>(d.lines)
      .slice(0, MOST.lines)
      .map((l) => ({ label: textOf(l.label), hint: textOf(l.hint) })),
    choices: textsOf(d.choices).slice(0, MOST.choices),
    picture: null,
  };
}

/** Nothing has been written, so it can be replaced without asking. */
export const isEmptyDraft = (d: PostDraft) =>
  JSON.stringify(tidyDraft(d)) === JSON.stringify(EMPTY_DRAFT);

/** Why a post can't be sent yet, or null. */
export function draftProblem(draft: PostDraft): string | null {
  const d = tidyDraft(draft);
  if (!d.title && !d.words && !d.picture && d.lines.length === 0)
    return "Write something, or add a picture.";
  if (d.style && !d.title) return "A flyer needs a title: it is the big words on it.";
  const texts = [
    d.title,
    d.words,
    d.topic,
    ...d.choices,
    ...d.lines.flatMap((l) => [l.label, l.hint]),
  ];
  if (texts.some(hasLink)) return "Leave web addresses out, so students are safe from bad links.";
  if (d.words.length > MOST.words) return "Keep the words under 2,000 letters.";
  if (new Set(d.choices).size < d.choices.length) return "Two buttons say the same.";
  return null;
}

/** The draft as students will see it. */
export const previewOf = (draft: PostDraft, showsAt: number): Post => {
  const { picture, topic, ...d } = tidyDraft(draft);
  return {
    ...d,
    id: "preview",
    topic: topic || null,
    hasPicture: !!picture,
    showsAt,
    counts: null,
    mine: { seen: true, kept: false, choice: null, page: null },
  };
};

/** A post made ready to send again, to this class or another. Its picture isn't in the list. */
export const draftOf = (p: Post): PostDraft => ({
  title: p.title,
  words: p.words,
  topic: p.topic ?? "",
  style: p.style,
  art: p.art,
  lines: p.lines,
  choices: p.choices,
  picture: null,
});

/** The kind of a picture from the first letters of its base64, or null: never trust the sender. */
const PICTURE_STARTS = { "/9j/": "image/jpeg", UklGR: "image/webp" };
export function pictureSource(base64: unknown): string | null {
  if (typeof base64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const kind = Object.entries(PICTURE_STARTS).find(([start]) => base64.startsWith(start))?.[1];
  return kind ? `data:${kind};base64,${base64}` : null;
}
