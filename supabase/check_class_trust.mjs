/**
 * Runs the migration for replies, registered mentors and reports on a throwaway database in
 * memory, on top of the files it needs, and plays each person in turn: mentors, students,
 * strangers, staff. It never connects to anything.
 *
 *   node supabase/check_class_trust.mjs <folder where @electric-sql/pglite is installed>
 *
 * Run the trades and lessons checks with it on top too. PGlite is one connection, so two
 * people asking at the very same moment can't be tried here.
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
  process.argv[3] ?? "./migrations/20261219160000_class_trust.sql",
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
const [CLASS, SECOND, THEIRS, TASK] = [100, 101, 200, 301].map(id);
const STAFF = id(7);
const EXTRA = [8, 9, 10, 11].map(id);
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

const MINUTE = 60_000;
const DAY = 86_400_000;
const now = Date.now();
const iso = (t) => new Date(t).toISOString();

await db.query("insert into private.staff values ($1)", [STAFF]);
await db.query("update auth.users set email_confirmed_at = null where id = $1", [STRANGER]);

// ---------------------------------------------------------------- registering to teach
const answers = {
  name: "Ama Mensah",
  academy: "London Open Traders",
  channels: [{ on: "telegram", name: "londonopen" }],
  trading: "3 to 5",
  teaching: "1 to 2",
  students: "11 to 50",
  style: "Liquidity and structure",
};
const register = (who, change = {}) =>
  one(who, "select public.mentor_register($1)", [JSON.stringify({ ...answers, ...change })]);
const meOf = async (who) => (await as(who, "select * from public.mentor_me()"))[0];
const settings = {
  name: "London class",
  mentorName: "Ama",
  approveStudents: true,
  startingBalance: 2500,
  maxStudents: 50,
  inviteDays: 30,
};
const save = (who, cls, change = {}) =>
  one(who, "select public.class_save($1, $2)", [cls, JSON.stringify({ ...settings, ...change })]);

check("no class without a registration", /register first/.test(await save(MENTOR, CLASS)), true);
check("nobody can't register", refused(await register(null)), true);
check("nor someone whose email isn't confirmed", await register(STRANGER), "email");
for (const [what, change, want] of [
  ["their own standing in the answers", { standing: "verified" }, "answers"],
  ["no name", { name: "" }, "name"],
  ["a web address as a name", { name: "see evil.com" }, "name"],
  ["a hidden character", { academy: "a\u202Eb" }, "academy"],
  ["years that aren't a choice", { trading: "100" }, "trading"],
  ["no channel", { channels: [] }, "channels"],
  [
    "a web address as a channel",
    { channels: [{ on: "x", name: "https://evil.com/a" }] },
    "channels",
  ],
  ["a service we don't know", { channels: [{ on: "evil", name: "abc" }] }, "channels"],
  ["more in a channel", { channels: [{ on: "x", name: "abc", go: "y" }] }, "channels"],
])
  check(`refuses ${what}`, await register(MENTOR, change), want);
check("a mentor registers", await register(MENTOR), "ok");
const mine = await meOf(MENTOR);
check("as a starter, with 5 students", [mine.standing, mine.most_students], ["starter", 5]);
check("and a proof to show", /^JAGUAR-[A-Z2-9]{6}$/.test(mine.proof), true);
check("they can correct the answers", await register(MENTOR, { academy: "" }), "ok");
check("and keep the same proof", (await meOf(MENTOR)).proof, mine.proof);
check("someone else sees no registration", await meOf(AMA), undefined);
check("now they can make a class", await save(MENTOR, CLASS), "");
await save(MENTOR, SECOND);
check(
  "their class still can't be saved by another mentor",
  (await register(OTHER)) === "ok" && refused(await save(OTHER, CLASS)),
  true,
);
await save(OTHER, THEIRS);

// --------------------------------------------------------------- the starter's 5 students
const inviteOf = async (who, cls) =>
  (await as(who, "select * from public.class_new_invite($1)", [cls]))[0];
const invite = await inviteOf(MENTOR, CLASS);
const second = await inviteOf(MENTOR, SECOND);
const join_ = (who, i) => one(who, "select public.class_join($1, $2, 'Student')", [i.link, i.code]);
const decide = (who, cls, student, letIn = true) =>
  one(who, "select public.class_decide($1, $2, $3)", [cls, student, letIn]);
check(
  "a student sees who teaches before joining",
  (await one(AMA, "select public.class_look($1)", [invite.link])).teacher,
  "starter",
);
for (const who of [AMA, KOFI, YAW, EXTRA[0]]) {
  await join_(who, invite);
  await decide(MENTOR, CLASS, who);
}
await db.query("update auth.users set email_confirmed_at = now() where id = $1", [STRANGER]);
await join_(EXTRA[1], second);
check("the fifth, in another class, is fine", await decide(MENTOR, SECOND, EXTRA[1]), "ok");
await join_(EXTRA[2], invite);
check("the sixth is told why", await decide(MENTOR, CLASS, EXTRA[2]), "starter");
const statusOf = async (student, cls) =>
  (
    await db.query("select status from public.class_members where class_id = $1 and student = $2", [
      cls,
      student,
    ])
  ).rows[0]?.status;
check("and still waits", await statusOf(EXTRA[2], CLASS), "waiting");
await join_(AMA, second);
check("someone already in counts once", await decide(MENTOR, SECOND, AMA), "ok");
await save(MENTOR, CLASS, { approveStudents: false });
check("no way around it by letting everyone in", await join_(EXTRA[3], invite), "waiting");

// ----------------------------------------------------------------------------- staff
const staffDecide = (who, person, standing, why = "Checked the Telegram bio.") =>
  one(who, "select public.staff_decide($1, $2, $3)", [person, standing, why]);
for (const who of [MENTOR, AMA, STRANGER, null]) {
  check(
    `${WHO.get(who)} can't verify anybody`,
    refused(await staffDecide(who, MENTOR, "verified")),
    true,
  );
  check(
    `${WHO.get(who)} can't list mentors`,
    refused(await as(who, "select * from public.staff_mentors()")),
    true,
  );
  check(
    `${WHO.get(who)} can't read reports`,
    refused(await as(who, "select * from public.staff_reports()")),
    true,
  );
}
await register(STAFF);
check("staff can't verify themselves", refused(await staffDecide(STAFF, STAFF, "verified")), true);
check(
  "a standing that isn't one",
  /check this/.test(await staffDecide(STAFF, MENTOR, "king")),
  true,
);
const listed = (await as(STAFF, "select * from public.staff_mentors()")).find(
  (m) => m.person === MENTOR,
);
check(
  "staff see the answers and the number of students",
  [listed.about.name, Number(listed.students)],
  ["Ama Mensah", 5],
);
check("staff verify the mentor", await staffDecide(STAFF, MENTOR, "verified"), true);
check("who has no limit now", (await meOf(MENTOR)).most_students, null);
check("the sixth comes in", await decide(MENTOR, CLASS, EXTRA[2]), "ok");
check(
  "students see verified",
  (await as(AMA, "select * from public.class_mine()"))[0].teacher,
  "verified",
);
check(
  "a verified mentor can't quietly become someone else",
  await register(MENTOR, { name: "Brad" }),
  "verified",
);
check("the checked name stayed", (await meOf(MENTOR)).about.name, "Ama Mensah");

// --------------------------------------------------------------------- replies to a trade
await db.exec(
  "update public.class_members set decided_at = now() - interval '3 days' where status = 'in'",
);
const task = {
  title: "Two careful trades",
  symbol: "EUR_USD",
  trades: 2,
  startsAt: now - 2 * DAY,
  dueAt: now + 2 * DAY,
  questions: [],
  chart: null,
  maxRiskPct: 1,
  maxDailyLossPct: null,
  maxTradesPerDay: null,
  needStop: true,
  minReward: null,
  hours: null,
  side: null,
  strict: [],
  countBroken: true,
  timeZone: "Africa/Accra",
};
await one(MENTOR, "select public.class_task_add($1, $2, $3)", [CLASS, TASK, JSON.stringify(task)]);
const open = (who, trade) =>
  one(
    who,
    "select public.class_trade_open($1,'jaguar-paper-v1:c',$2,'EUR_USD','buy',null,1.1,1.09,1.13,25,2500,$3,'[]','limit')",
    [TASK, trade, iso(now - 30 * MINUTE)],
  );
check("trades still arrive, with their order type", await open(AMA, "a1"), "ok");
await open(KOFI, "k1");
const trades = await as(MENTOR, "select * from public.class_trades_read($1)", [CLASS]);
check(
  "as before",
  trades.every((t) => t.order_type === "limit"),
  true,
);
const amas = trades.find((t) => t.student === AMA).id;
const kofis = trades.find((t) => t.student === KOFI).id;
const reply = (
  who,
  trade,
  words = "You chased this candle.\nWait for the pullback.",
  at = null,
  price = null,
) => one(who, "select public.class_reply_send($1, $2, $3, $4)", [trade, words, at, price]);
const replies = (who, cls = CLASS) => as(who, "select * from public.class_replies_read($1)", [cls]);
const reviews = (who) => as(who, "select * from public.class_reviews_read($1)", [CLASS]);
check("nothing is reviewed yet", await reviews(MENTOR), []);
check("the mentor writes on a trade", await reply(MENTOR, amas), "ok");
check(
  "and on an exact spot",
  await reply(MENTOR, amas, "Here.", iso(now - 20 * MINUTE), 1.101),
  "ok",
);
for (const who of [AMA, KOFI, OTHER, STRANGER, STAFF, null])
  check(`${WHO.get(who) ?? "staff"} can't`, refused(await reply(who, amas)), true);
check("nor on a trade that isn't there", refused(await reply(MENTOR, id(999))), true);
for (const [what, words, at, price, want] of [
  ["no words", "", null, null, "text"],
  ["a web address", "join t.me/x at evil.com", null, null, "text"],
  ["1,001 letters", "x".repeat(1001), null, null, "text"],
  ["a time without a price", "Here", iso(now - DAY), null, "odd"],
  ["a spot in the future", "Here", iso(now + DAY), 1.1, "odd"],
  ["a price that isn't a number", "Here", iso(now - DAY), "NaN", "odd"],
])
  check(`refuses ${what}`, await reply(MENTOR, amas, words, at, price), want);
check("the student reads both", (await replies(AMA)).length, 2);
check("with the line break", (await replies(AMA))[0].words.includes("\n"), true);
check("another student reads none", await replies(KOFI), []);
for (const who of [OTHER, STRANGER, null])
  check(`${WHO.get(who)} can't read them`, refused(await replies(who)), true);
const [firstReply, spotReply] = await replies(AMA);
const seen = (who, r, word = null) =>
  one(who, "select public.class_reply_seen($1, $2)", [r.id, word]);
check("another student can't answer for them", await seen(KOFI, firstReply, "got it"), false);
check("nor the mentor", await seen(MENTOR, firstReply, "got it"), false);
check(
  "an answer is one of two words",
  refused(await seen(AMA, firstReply, "call me on 024")),
  true,
);
check("the student has a question", await seen(AMA, firstReply, "question"), true);
const back = (await replies(MENTOR)).find((r) => r.id === firstReply.id);
check("the mentor sees it", [back.answer, back.seen_at !== null], ["question", true]);
check(
  "opening it again keeps the answer",
  (await seen(AMA, firstReply)) && (await replies(AMA))[0].answer,
  "question",
);
const remove = (who, r) => one(who, "select public.class_reply_remove($1)", [r.id]);
for (const who of [AMA, OTHER, null])
  check(`${WHO.get(who)} can't take it back`, refused(await remove(who, spotReply)), true);
check("the mentor can", await remove(MENTOR, spotReply), true);
const gone = (await replies(AMA)).find((r) => r.id === spotReply.id);
check("then its words are gone for the student", [gone.removed, gone.words], [true, ""]);
check(
  "but kept for a report",
  (await db.query("select words from private.class_replies where id = $1", [spotReply.id])).rows[0]
    .words,
  "Here.",
);
check(
  "a reply also says the mentor saw the trade",
  (await reviews(AMA)).map((r) => r.trade),
  [amas],
);
const review = (who, list) => one(who, "select public.class_trades_review($1, $2)", [CLASS, list]);
check("many are marked as seen at once, each counted once", await review(MENTOR, [amas, kofis]), 1);
check(
  "a student sees it only on their own",
  (await reviews(KOFI)).map((r) => r.trade),
  [kofis],
);
for (const who of [AMA, OTHER, null])
  check(`${WHO.get(who)} can't mark trades`, refused(await review(who, [kofis])), true);
for (let i = 0; i < 19; i++) await reply(MENTOR, amas, `Note ${i}`);
check("20 on one trade, and no more", await reply(MENTOR, amas), "full");

// --------------------------------------------------------------------------- reports
const report = (who, reason = "money", words = "Asked me to send money to t.me/x", cls = CLASS) =>
  one(who, "select public.class_report($1, $2, $3)", [cls, reason, words]);
check("a student reports", await report(AMA), "ok");
check(
  "so can one who was refused",
  (await decide(MENTOR, CLASS, KOFI, false)) === "ok" && (await report(KOFI, "rude", "")),
  "ok",
);
check("someone never in the class can't", refused(await report(STRANGER)), true);
check("nor nobody", refused(await report(null)), true);
check("a reason that isn't one", await report(AMA, "boring"), "text");
for (let i = 0; i < 4; i++) await report(AMA);
check("five a day", await report(AMA), "today");
const list = await as(STAFF, "select * from public.staff_reports()");
check("staff read them, and not who sent them", [list.length, "reporter" in list[0]], [6, false]);
check(
  "staff see how many are open",
  Number(
    (await as(STAFF, "select * from public.staff_mentors()")).find((m) => m.person === MENTOR)
      .open_reports,
  ),
  6,
);
check(
  "staff close one",
  await one(STAFF, "select public.staff_report_close($1)", [list[0].id]),
  true,
);
check(
  "the mentor can't",
  refused(await one(MENTOR, "select public.staff_report_close($1)", [list[1].id])),
  true,
);
check("a removed student can't get replies", await reply(MENTOR, kofis), "gone");

// --------------------------------------------------------------------------- stopped
check(
  "staff stop the mentor",
  await staffDecide(STAFF, MENTOR, "stopped", "Asked students for money."),
  true,
);
check("who can't write", refused(await reply(MENTOR, amas)), true);
check(
  "nor change the class",
  refused(await save(MENTOR, CLASS)) || /register first/.test(await save(MENTOR, CLASS)),
  true,
);
check("nor make a new one", /register first/.test(await save(MENTOR, id(777))), true);
check("nor let anyone in", refused(await decide(MENTOR, CLASS, EXTRA[3])), true);
check("nor register again", await register(MENTOR), "stopped");
check(
  "their link opens nothing",
  await one(STRANGER, "select public.class_look($1)", [invite.link]),
  null,
);
check("and nobody joins", await join_(STRANGER, invite), "ended");
check("no new trades reach them", await open(AMA, "a2"), "gone");
check(
  "a student sees they were stopped",
  (await as(AMA, "select * from public.class_mine()"))[0].teacher,
  "stopped",
);
check("and can still leave", await one(AMA, "select public.class_leave($1)", [CLASS]), null);
check("another mentor is untouched", await save(OTHER, THEIRS, { name: "Still here" }), "");

// --------------------------------------------------------------- tables and old functions
for (const table of ["class_replies", "mentors", "class_reports", "staff"])
  for (const who of [MENTOR, AMA, STAFF, null])
    check(
      `${WHO.get(who) ?? "staff"} can't touch private.${table}`,
      [
        refused(await as(who, `select * from private.${table}`)),
        refused(await as(who, `delete from private.${table}`)),
      ],
      [true, true],
    );
for (const call of [
  `private.class_save_before_trust('${id(778)}', '{}')`,
  `private.class_join_before_trust('a', 'b', 'c')`,
  `private.class_decide_before_trust('${CLASS}', '${AMA}', true)`,
])
  check(
    `no way around through ${call.slice(8, 34)}`,
    refused(await as(AMA, `select ${call}`)),
    true,
  );

// The schema is closed as well, so this asks about the functions' own lock: one lock
// left open must not hide behind the other.
const left = await db.query(`
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and (has_function_privilege('authenticated', p.oid, 'execute')
    or has_function_privilege('anon', p.oid, 'execute'))`);
check("no inner function can be called from outside", left.rows, []);

// ------------------------------------------------------------------------- the end
await db.query("delete from auth.users where id = any ($1)", [[AMA, MENTOR]]);
const { rows } = await db.query(`select
  (select count(*)::int from private.class_replies) replies,
  (select count(*)::int from private.class_reports where mentor is null and class_name <> '') reports,
  (select count(*)::int from private.mentors where person = '${MENTOR}') mentor`);
check("deleted accounts take replies and answers along; reports stay, without names", rows[0], {
  replies: 0,
  reports: 6,
  mentor: 0,
});

console.log(failed ? `\n${failed} of ${checks} WRONG` : `\nAll good, ${checks} checks`);
process.exit(failed ? 1 : 0);
