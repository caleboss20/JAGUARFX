/**
 * Runs the migration for class posts on a throwaway database in memory, on top of the files it
 * needs, and plays each person in turn. It never connects to anything.
 *
 *   node supabase/check_class_posts.mjs <folder where @electric-sql/pglite is installed>
 *
 * Run the trades, lessons and trust checks too after changing anything they share.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const require = createRequire(join(process.argv[2], "package.json"));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { PGlite } = await load("@electric-sql/pglite");
const { pgcrypto } = await load("@electric-sql/pglite/contrib/pgcrypto");

const db = await PGlite.create({ extensions: { pgcrypto } });
// Supabase gives its app roles everything on new tables and functions, so the files have to take it away.
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema extensions; create schema vault; create schema private;
  grant usage on schema public, auth, extensions to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table vault.secrets (name text unique, secret text);
  create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(s text, n text, d text) returns void language sql as
    $$ insert into vault.secrets values (n, s) $$;
`);
for (const file of [
  "20261218130000_trade_checks",
  "20261218150000_class_joining",
  "20261219090000_class_trades",
])
  await db.exec(readFileSync(new URL(`./migrations/${file}.sql`, import.meta.url), "utf8"));
for (const file of [
  "./migrations/20261219140000_class_lessons.sql",
  "./migrations/20261219160000_class_trust.sql",
  process.argv[3] ?? "./migrations/20261219200000_class_posts.sql",
])
  await db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));

let failed = 0;
let checks = 0;
const check = (name, got, want) => {
  checks += 1;
  // The database keeps an object's fields in its own order, so the order doesn't count.
  const ok = isDeepStrictEqual(got, want);
  if (!ok) failed += 1;
  console.log(ok ? "ok   " : "WRONG", name, ok ? "" : `got ${JSON.stringify(got)}`);
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [MENTOR, OTHER, AMA, KOFI, YAW, STRANGER] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(id);
const [CLASS, THEIRS] = [100, 200].map(id);
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  await db.query("insert into auth.users values ($1)", [id(n)]);
const WHO = new Map([
  [MENTOR, "the mentor"],
  [OTHER, "another mentor"],
  [AMA, "a student"],
  [YAW, "a student still waiting"],
  [STRANGER, "a stranger"],
  [null, "nobody"],
]);

/** Runs one query as a signed-in person, or as nobody (null). Gives rows, or the error's words. */
async function as(who, sql, values = []) {
  await db.query("select set_config('test.uid', $1, false)", [who ?? ""]);
  await db.exec(`set role ${who ? "authenticated" : "anon"}`);
  try {
    return (await db.query(sql, values)).rows;
  } catch (e) {
    return e.message;
  } finally {
    await db.exec("reset role");
  }
}
const one = async (...args) => {
  const rows = await as(...args);
  return typeof rows === "string" ? rows : Object.values(rows[0] ?? {})[0];
};
const refused = (v) => typeof v === "string" && /not allowed|permission denied/.test(v);

const DAY = 86_400_000;
const now = Date.now();
const iso = (t) => new Date(t).toISOString();

await db.query(
  "insert into private.mentors (person, standing, about, proof) select unnest($1::uuid[]), 'verified', '{}', 'x'",
  [[MENTOR, OTHER]],
);
for (const [who, cls] of [
  [MENTOR, CLASS],
  [OTHER, THEIRS],
]) {
  const settings = {
    name: "London class",
    mentorName: "Ama",
    approveStudents: true,
    startingBalance: 2500,
    maxStudents: 50,
    inviteDays: 30,
  };
  check(
    "a class",
    await one(who, "select public.class_save($1, $2)", [cls, JSON.stringify(settings)]),
    "",
  );
}
await db.query(
  `insert into public.class_members (class_id, student, name, status, decided_at)
   values ($1, $2, 'Ama', 'in', now()), ($1, $3, 'Kofi', 'in', now()), ($1, $4, 'Yaw', 'waiting', null)`,
  [CLASS, AMA, KOFI, YAW],
);

// ------------------------------------------------------------------------- posting
const [WORDS, FLYER, PAGE, LATER, WICK] = [501, 502, 503, 504, 506].map(id);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const LINES = [
  { label: "What I trade", hint: "Gold only" },
  { label: "Risk per trade", hint: "1% of my account" },
];
const post = (who, cls, p) =>
  one(who, "select public.class_post_add($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [
    cls,
    p.id,
    p.title ?? "Good morning",
    p.words ?? "Make today count! \u{1F525}",
    p.style ?? null,
    JSON.stringify(p.lines ?? []),
    JSON.stringify(p.choices ?? []),
    p.picture ?? null,
    p.topic ?? null,
    p.shows ?? null,
  ]);
const read = (who, cls = CLASS, before = "infinity") =>
  as(who, "select * from public.class_posts_read($1, $2)", [cls, before]);
const find = async (who, wanted) => (await read(who)).find((p) => p.id === wanted);

check("the mentor posts, emoji too", await post(MENTOR, CLASS, { id: WORDS }), "ok");
check(
  "sent twice is one post",
  [await post(MENTOR, CLASS, { id: WORDS }), (await read(MENTOR)).length],
  ["ok", 1],
);
check("a flyer Jaguar draws", await post(MENTOR, CLASS, { id: id(505), style: "dawn" }), "ok");
check(
  "a flyer with a picture",
  await post(MENTOR, CLASS, { id: FLYER, picture: JPEG.toString("base64") }),
  "ok",
);
check("a page to fill in", await post(MENTOR, CLASS, { id: PAGE, lines: LINES }), "ok");
check(
  "everything in one post, without a title",
  await post(MENTOR, CLASS, {
    id: WICK,
    title: "",
    words: "Don't trade the wick.\n\u2192 Trade the close.",
    lines: LINES,
    choices: ["Caught by a wick before", "Not yet"],
    style: "dawn",
  }),
  "ok",
);
check("one for tomorrow", await post(MENTOR, CLASS, { id: LATER, shows: iso(now + DAY) }), "ok");
for (const who of [OTHER, AMA, YAW, STRANGER, null])
  check(`${WHO.get(who)} can't post`, refused(await post(who, CLASS, { id: id(600) })), true);
check("nor take over somebody's post id", refused(await post(OTHER, THEIRS, { id: WORDS })), true);
const svg = Buffer.from("<svg onload='alert(1)'>" + " ".repeat(200));
for (const [what, p, want] of [
  ["a title of 81 letters", { title: "x".repeat(81) }, "text"],
  ["a web address", { words: "Join t.me/x on evil.com" }, "text"],
  ["2,001 letters", { words: "x".repeat(2001) }, "text"],
  ["a hidden character", { title: "a\u202Eb" }, "text"],
  ["nothing at all", { title: "", words: " " }, "empty"],
  ["five buttons", { choices: ["a", "b", "c", "d", "e"] }, "choices"],
  ["the same button twice", { choices: ["Yes", "Yes"] }, "choices"],
  ["a web address on a button", { choices: ["evil.com"] }, "choices"],
  ["13 lines", { lines: Array(13).fill(LINES[0]) }, "lines"],
  ["more in a line", { lines: [{ ...LINES[0], go: "x" }] }, "lines"],
  ["a web address in a line", { lines: [{ label: "evil.com", hint: "" }] }, "lines"],
  ["an SVG", { picture: svg.toString("base64") }, "picture"],
  ["a picture that isn't base64", { picture: "data:image/png;base64,AAAA" }, "picture"],
  [
    "a picture that is too big",
    { picture: Buffer.concat([JPEG, Buffer.alloc(300_000)]).toString("base64") },
    "picture",
  ],
  ["a style with code", { style: "x;url(" }, "picture"],
  ["a day too far away", { shows: iso(now + 91 * DAY) }, "when"],
])
  check(`refuses ${what}`, await post(MENTOR, CLASS, { id: id(601), ...p }), want);

// ------------------------------------------------------------------------- reading
check("a student sees what shows now", (await read(AMA)).length, 5);
check("and not tomorrow's", await find(AMA, LATER), undefined);
check("the mentor does", (await read(MENTOR)).length, 6);
check("newest first", (await read(MENTOR))[0].id, LATER);
check(
  "older ones by asking before a moment",
  (await read(MENTOR, CLASS, iso(now - DAY))).length,
  0,
);
for (const who of [YAW, OTHER, STRANGER, null]) {
  check(`${WHO.get(who)} can't read`, refused(await read(who)), true);
  check(
    `${WHO.get(who)} can't open the picture`,
    refused(await one(who, "select public.class_post_picture($1)", [FLYER])),
    true,
  );
}
check(
  "a student gets the picture whole",
  await one(AMA, "select public.class_post_picture($1)", [FLYER]),
  JPEG.toString("base64"),
);
check(
  "but not one for tomorrow",
  refused(await one(AMA, "select public.class_post_picture($1)", [LATER])),
  true,
);

const saw = (who, p) => one(who, "select public.class_post_saw($1)", [p]);
check("a student saw it, once", [await saw(AMA, WORDS), await saw(AMA, WORDS)], [true, false]);
check("the mentor is told how many", Number((await find(MENTOR, WORDS)).seen), 1);
check("students aren't", (await find(KOFI, WORDS)).seen, null);
check("the mentor doesn't count", refused(await saw(MENTOR, WORDS)), true);
check("nobody says they saw tomorrow's", refused(await saw(AMA, LATER)), true);

// -------------------------------------------------------------------- filling it in
const fill = (who, p, answers) =>
  one(who, "select public.class_post_fill($1, $2)", [p, JSON.stringify(answers)]);
const pages = (who, p = PAGE) => as(who, "select * from public.class_post_pages($1)", [p]);
check("a student fills in the page", await fill(AMA, PAGE, ["Gold only", "1%"]), "ok");
check("and changes it", await fill(AMA, PAGE, ["Gold only", "0.5%"]), "ok");
check("with a line left empty", await fill(KOFI, PAGE, ["", "2%"]), "ok");
check("a student reads back their own", (await find(AMA, PAGE)).my_page, ["Gold only", "0.5%"]);
check("not another's", (await find(KOFI, PAGE)).my_page, ["", "2%"]);
check("the mentor reads them all", (await pages(MENTOR)).map((p) => p.filled[1]).sort(), [
  "0.5%",
  "2%",
]);
for (const who of [AMA, OTHER, STRANGER, null])
  check(`${WHO.get(who)} can't read the pages`, refused(await pages(who)), true);
for (const [what, answers] of [
  ["too few lines", ["a"]],
  ["a line that isn't text", ["a", 1]],
  ["a web address", ["a", "evil.com"]],
  ["301 letters", ["a", "x".repeat(301)]],
  ["no list", { a: 1 }],
])
  check(`refuses ${what}`, await fill(AMA, PAGE, answers), "text");
check("plain words can't be filled in", refused(await fill(AMA, WORDS, [])), true);
check("someone waiting can't fill in", refused(await fill(YAW, PAGE, ["a", "b"])), true);

// --------------------------------------------------------------------------- buttons
const tap = (who, p, n) => one(who, "select public.class_post_tap($1, $2)", [p, n]);
check(
  "a student taps a button, then another",
  [await tap(AMA, WICK, 0), await tap(AMA, WICK, 1)],
  [true, true],
);
await tap(KOFI, WICK, 1);
check("the mentor sees a count for each", (await find(MENTOR, WICK)).tapped, [0, 2]);
check(
  "and who tapped what",
  (await pages(MENTOR, WICK)).map((p) => p.choice),
  [1, 1],
);
const tapped = await find(AMA, WICK);
check("a student sees their own, not the counts", [tapped.my_choice, tapped.tapped], [1, null]);
await fill(AMA, WICK, ["Gold", "1%"]);
await tap(AMA, WICK, 0);
check("tapping keeps what was filled in", (await find(AMA, WICK)).my_page, ["Gold", "1%"]);
for (const [what, who, p, n] of [
  ["a button that isn't there", AMA, WICK, 2],
  ["a button before the first", AMA, WICK, -1],
  ["no button", AMA, WICK, null],
  ["a post without buttons", AMA, WORDS, 0],
  ["someone waiting", YAW, WICK, 0],
  ["the mentor", MENTOR, WICK, 0],
])
  check(`refuses a tap: ${what}`, refused(await tap(who, p, n)), true);

// ------------------------------------------------------------- the library of old posts
const [MARCH, APRIL] = [507, 508].map(id);
await post(MENTOR, CLASS, {
  id: MARCH,
  title: "Risk small",
  words: "Closing early costs you.",
  topic: "Mindset",
});
await post(MENTOR, CLASS, {
  id: APRIL,
  title: "R\u00e9sum\u00e9 of the week",
  words: "Wicks and XAUUSD.",
  topic: "Entries",
});
await db.query("update private.class_posts set shows_at = '2026-03-10T09:00Z' where id = $1", [
  MARCH,
]);
await db.query("update private.class_posts set shows_at = '2026-04-10T09:00Z' where id = $1", [
  APRIL,
]);
const library = async (who, { before = "infinity", find = null, about = null, kept = false }) =>
  (
    await as(who, "select * from public.class_posts_read($1,$2,$3,$4,$5)", [
      CLASS,
      before,
      find,
      about,
      kept,
    ])
  ).map((p) => p.id);
check("March, nine months ago, without scrolling", await library(AMA, { before: "2026-04-01" }), [
  MARCH,
]);
check("a word finds its other forms: close, closing", await library(AMA, { find: "close early" }), [
  MARCH,
]);
check("the start of a word is enough, in capitals too", await library(AMA, { find: "XAU" }), [
  APRIL,
]);
check("wick finds wicks, the newest first", await library(AMA, { find: "wick" }), [WICK, APRIL]);
check("every word has to be there", await library(AMA, { find: "wick march" }), []);
check("accents work", await library(AMA, { find: "r\u00e9sum" }), [APRIL]);
check("a topic", await library(AMA, { about: "Mindset" }), [MARCH]);
check("search and topic together", await library(AMA, { find: "wick", about: "Mindset" }), []);
check(
  "tomorrow's post isn't found",
  (await library(AMA, { find: "count" })).includes(LATER),
  false,
);
for (const odd of ["' | !! & ( :*", "a' or 1=1 --", "\\", "\u{1F525}", "x".repeat(5000)])
  check(`an odd search breaks nothing: ${odd.slice(0, 14)}`, await library(AMA, { find: odd }), []);
check("an empty search is no search", (await library(AMA, { find: "  " })).length > 3, true);
const keep = (who, p, on) => one(who, "select public.class_post_keep($1, $2)", [p, on]);
check("a student saves one", await keep(AMA, MARCH, true), true);
check("and finds it under saved", await library(AMA, { kept: true }), [MARCH]);
check("another student's saved stays empty", await library(KOFI, { kept: true }), []);
const shelves = (who) => one(who, "select public.class_posts_shelves($1)", [CLASS]);
const shelf = await shelves(AMA);
check(
  "the shelves: months, topics, saved",
  [shelf.months["2026-03"], shelf.topics, shelf.kept],
  [1, { Mindset: 1, Entries: 1 }, 1],
);
check(
  "tomorrow's isn't counted for a student",
  Object.values((await shelves(MENTOR)).months).reduce((a, b) => a + b) -
    Object.values(shelf.months).reduce((a, b) => a + b),
  1,
);
check("another student's count of saved ones stays 0", (await shelves(KOFI)).kept, 0);
check(
  "taking it off",
  [await keep(AMA, MARCH, false), await library(AMA, { kept: true })],
  [false, []],
);
for (const who of [YAW, OTHER, STRANGER, null]) {
  check(
    `${WHO.get(who)} can't search`,
    refused(await as(who, "select * from public.class_posts_read($1,'infinity','wick')", [CLASS])),
    true,
  );
  check(`${WHO.get(who)} can't see the shelves`, refused(await shelves(who)), true);
  check(`${WHO.get(who)} can't save`, refused(await keep(who, MARCH, true)), true);
}
check(
  "a topic can't be a web address",
  await post(MENTOR, CLASS, { id: id(602), topic: "evil.com" }),
  "text",
);

// -------------------------------------------------------------------- taking it back
const remove = (who, p) => one(who, "select public.class_post_remove($1)", [p]);
for (const who of [AMA, OTHER, null])
  check(`${WHO.get(who)} can't take a post back`, refused(await remove(who, FLYER)), true);
check("the mentor can", await remove(MENTOR, FLYER), true);
check("then it is gone for the student", await find(AMA, FLYER), undefined);
check(
  "and its picture too",
  refused(await one(AMA, "select public.class_post_picture($1)", [FLYER])),
  true,
);
check(
  "but kept for a report",
  (await db.query("select count(*)::int n from private.class_posts where id = $1", [FLYER])).rows[0]
    .n,
  1,
);
for (let i = 0; i < 12; i++) await post(MENTOR, CLASS, { id: id(700 + i) });
check("20 a day, and no more", await post(MENTOR, CLASS, { id: id(730) }), "today");

// ---------------------------------------------------------- leaving, stopping, closed tables
await db.query("update public.class_members set status = 'left' where student = $1", [KOFI]);
check("someone who left reads nothing", refused(await read(KOFI)), true);
check("and their page is no longer shown", (await pages(MENTOR)).length, 1);
await db.query("update private.mentors set standing = 'stopped' where person = $1", [MENTOR]);
check("a stopped mentor can't post", refused(await post(MENTOR, CLASS, { id: id(800) })), true);
check("and students see none of their posts", await read(AMA), []);
check("nor a picture or page", refused(await saw(AMA, PAGE)), true);
for (const table of ["class_posts", "class_post_seen"])
  for (const who of [MENTOR, AMA, null])
    check(
      `${WHO.get(who)} can't touch private.${table}`,
      [
        refused(await as(who, `select * from private.${table}`)),
        refused(await as(who, `delete from private.${table}`)),
      ],
      [true, true],
    );
const left = await db.query(`
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute'))
    or (n.nspname = 'public' and p.proname like 'class\\_%' and has_function_privilege('anon', p.oid, 'execute'))`);
check("no inner function from outside, and nothing without signing in", left.rows, []);
await db.query("delete from auth.users where id = $1", [AMA]);
check(
  "a deleted account takes its pages along",
  (await db.query("select count(*)::int n from private.class_post_seen where student = $1", [AMA]))
    .rows[0].n,
  0,
);

console.log(failed ? `\n${failed} of ${checks} WRONG` : `\nAll good, ${checks} checks`);
process.exit(failed ? 1 : 0);
