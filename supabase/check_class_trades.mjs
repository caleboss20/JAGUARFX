/**
 * Runs the class trades migration on a throwaway database in memory, on top of the
 * two it needs, and plays each person in turn: mentor, students, strangers. It
 * never connects to anything.
 *
 *   node supabase/check_class_trades.mjs <folder where @electric-sql/pglite is installed>
 *
 * Add later files as more arguments (migrations/20261219140000_class_lessons.sql) to see that
 * everything here still holds with it on top.
 *
 * PGlite is one connection, so two people asking at the very same moment can't
 * be tried here. Supabase's own parts (sign-in, the vault) are small stand-ins.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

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
// Later files on top, to see that they break nothing here: paths from this folder.
for (const later of process.argv.slice(3))
  await db.exec(readFileSync(new URL(later, import.meta.url), "utf8"));
const needsMentors = process.argv.slice(3).some((file) => file.includes("class_trust"));

let failed = 0;
let checks = 0;
const check = (name, got, want) => {
  checks += 1;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(ok ? "ok   " : "WRONG", name, ok ? "" : `got ${JSON.stringify(got)}`);
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [MENTOR, OTHER, AMA, KOFI, YAW, STRANGER] = [1, 2, 3, 4, 5, 6].map(id);
const [CLASS, THEIRS, TASK, SOON, OLD, THEIR_TASK] = [100, 200, 301, 302, 303, 304].map(id);
for (const n of [1, 2, 3, 4, 5, 6]) await db.query("insert into auth.users values ($1)", [id(n)]);
// Teaching needs a registration since class_trust: both mentors here are verified.
if (needsMentors)
  await db.query(
    "insert into private.mentors (person, standing, about, proof) select unnest($1::uuid[]), 'verified', '{}', 'x'",
    [[MENTOR, OTHER]],
  );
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

// ------------------------------------------------------- two classes, and students
const MINUTE = 60_000;
const DAY = 86_400_000;
const now = Date.now();
const iso = (t) => new Date(t).toISOString();
const settings = {
  name: "London class",
  mentorName: "Ama",
  approveStudents: true,
  startingBalance: 2500,
  maxStudents: 9,
  inviteDays: 30,
};
await as(MENTOR, "select public.class_save($1, $2)", [CLASS, JSON.stringify(settings)]);
await as(OTHER, "select public.class_save($1, $2)", [THEIRS, JSON.stringify(settings)]);
const [{ link, code }] = await as(MENTOR, "select * from public.class_new_invite($1)", [CLASS]);
for (const who of [AMA, KOFI, YAW])
  await as(who, "select public.class_join($1, $2, 'Student')", [link, code]);
for (const who of [AMA, KOFI])
  await as(MENTOR, "select public.class_decide($1, $2, true)", [CLASS, who]);
await db.exec("update public.class_members set decided_at = now() - interval '3 days'");

// -------------------------------------------------------------------- assignments
const task = {
  title: "Three trades with one setup",
  symbol: "EUR_USD",
  trades: 3,
  startsAt: now - 2 * DAY,
  dueAt: now + 2 * DAY,
  questions: ["Why this trade, and why now?"],
  chart: null,
  maxRiskPct: 1,
  maxDailyLossPct: null,
  maxTradesPerDay: 3,
  needStop: true,
  minReward: 2,
  hours: [{ from: "08:00", to: "17:00", zone: "Europe/London" }],
  side: null,
  strict: ["risk"],
  countBroken: true,
  timeZone: "Africa/Accra",
};
const add = (who, cls, taskId, change = {}) =>
  one(who, "select public.class_task_add($1, $2, $3)", [
    cls,
    taskId,
    JSON.stringify({ ...task, ...change }),
  ]);
const nextWeek = { startsAt: now + DAY, dueAt: now + 9 * DAY };
const ended = { startsAt: now - 9 * DAY, dueAt: now - DAY };
check("the mentor gives an assignment", await add(MENTOR, CLASS, TASK), "");
check("the same one again changes nothing", await add(MENTOR, CLASS, TASK), "");
check("its rules can't change", refused(await add(MENTOR, CLASS, TASK, { maxRiskPct: 5 })), true);
check("one for next week", await add(MENTOR, CLASS, SOON, nextWeek), "");
check("one that ended", await add(MENTOR, CLASS, OLD, ended), "");
check("another mentor gives theirs", await add(OTHER, THEIRS, THEIR_TASK), "");
for (const who of [OTHER, AMA, null])
  check(`${WHO.get(who)} can't give one`, refused(await add(who, CLASS, id(399))), true);
check("another mentor can't take its id", refused(await add(OTHER, THEIRS, TASK)), true);
for (const [what, change] of Object.entries({
  "a web address in the title": { title: "see evil.com" },
  "a web address in a question": { questions: ["look at www.evil.org"] },
  "a hidden character": { title: "Th\u202Eree" },
  "an unknown setting": { owner: OTHER },
  "a past chart": { chart: { candles: [] } },
  "half a trade": { trades: 1.5 },
  "501 trades": { trades: 501 },
  "trades as text": { trades: "3" },
  "a due date before the start": { dueAt: now - 3 * DAY },
  "a date in the year 9999": { dueAt: 253402300799000 },
  "a missing date": { dueAt: undefined },
  "a risk limit of 900%": { maxRiskPct: 900 },
  "a missing rule": { minReward: undefined },
  "an unknown strict rule": { strict: ["everything"] },
  "a side that isn't one": { side: "up" },
  "an empty list of hours": { hours: [] },
  "seven questions": { questions: Array(7).fill("Why now?") },
  "a question that is a list": { questions: [["a"]] },
  "a market with odd characters": { symbol: "EUR'; drop" },
  "9,000 letters": { questions: ["x".repeat(9000)] },
}))
  check(
    `refuses ${what}`,
    /check this setting/.test(await add(MENTOR, CLASS, id(398), change)),
    true,
  );

const tasksOf = async (who) => {
  const rows = await as(who, "select id from public.class_tasks_read($1)", [CLASS]);
  return typeof rows === "string" ? rows : rows.map((r) => r.id);
};
check("the mentor sees all three, latest first", await tasksOf(MENTOR), [SOON, TASK, OLD]);
check("a student sees only those that started", await tasksOf(AMA), [TASK, OLD]);
for (const who of [YAW, OTHER, STRANGER, null])
  check(`${WHO.get(who)} sees no assignment`, refused(await tasksOf(who)), true);

const cancel = (who, taskId) =>
  one(who, "select public.class_task_cancel($1, $2)", [CLASS, taskId]);
check("one that started can't be cancelled", await cancel(MENTOR, TASK), false);
check("another mentor can't cancel", refused(await cancel(OTHER, SOON)), true);
check("another class's isn't touched", await cancel(MENTOR, THEIR_TASK), false);
check("the mentor cancels the one to come", await cancel(MENTOR, SOON), true);

// ------------------------------------------------------------------------- trades
const ACCOUNT = "jaguar-paper-v1:class";
const opened = now - 30 * MINUTE;
const closed = now - 10 * MINUTE;
const trade = {
  task: TASK,
  account: ACCOUNT,
  trade: "t1",
  market: "EUR_USD",
  way: "buy",
  setup: "Breakout",
  entry: 1.1,
  stop: 1.09,
  target: 1.13,
  risk: 25,
  balance: 2500,
  opened: iso(opened),
  replies: '["It broke the high."]',
};
const open = (who, change = {}) =>
  one(
    who,
    "select public.class_trade_open($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
    Object.values({ ...trade, ...change }),
  );
const ending = { account: ACCOUNT, trade: "t1", exit: 1.12, result: 50, closed: iso(closed) };
const close = (who, change = {}) =>
  one(
    who,
    "select public.class_trade_close($1, $2, $3, $4, $5)",
    Object.values({ ...ending, ...change }),
  );
const read = (who, since = "-infinity", after = null) =>
  as(who, "select * from public.class_trades_read($1, $2, $3)", [CLASS, since, after]);

check("a student opens a trade", await open(AMA), "ok");
check("the same one again is fine", await open(AMA, { stop: 1.099, risk: 1 }), "ok");
const [first] = await read(AMA);
check(
  "and changed nothing; risk and reward are worked out here",
  [first.stop, first.risk_pct, Number(first.reward.toFixed(6)), first.result_pct],
  [1.09, 1, 3, null],
);
for (const who of [YAW, STRANGER, MENTOR])
  check(`${WHO.get(who)} can't trade for the class`, await open(who, { trade: "x" }), "gone");
check("nobody can't either", refused(await open(null)), true);
check("nor for another class", await open(AMA, { task: THEIR_TASK, trade: "x" }), "gone");
check("nor for no assignment", await open(AMA, { task: id(999), trade: "x" }), "gone");
for (const [what, change, want] of [
  ["a stop on the wrong side", { stop: 1.2 }, "odd"],
  ["a target on the wrong side", { target: 1.05 }, "odd"],
  ["a stop with no risk", { risk: null }, "odd"],
  ["risk with no stop", { stop: null }, "odd"],
  ["a price that isn't a number", { entry: "NaN" }, "odd"],
  ["an endless price", { entry: "Infinity" }, "odd"],
  ["no balance", { balance: 0 }, "odd"],
  ["a side that isn't one", { way: "up" }, "odd"],
  ["another kind of saved data", { account: "jaguar-journal" }, "odd"],
  ["a trade name with odd characters", { trade: "a b<script>" }, "odd"],
  ["answers that aren't a list", { replies: '"x"' }, "odd"],
  ["seven answers", { replies: JSON.stringify(Array(7).fill("a")) }, "odd"],
  ["a web address in an answer", { replies: '["see evil.com"]' }, "text"],
  ["a hidden character in an answer", { replies: JSON.stringify(["a\u202Eb"]) }, "text"],
  ["a trade from tomorrow", { opened: iso(now + DAY) }, "clock"],
  ["a trade from the end of time", { opened: "infinity" }, "clock"],
  ["a trade from before it started", { opened: iso(now - 2.5 * DAY) }, "early"],
  ["a trade after it was due", { task: OLD }, "late"],
])
  check(`refuses ${what}`, await open(AMA, { trade: "x", ...change }), want);
check(
  "one trade can't count for two assignments",
  await open(AMA, { task: OLD, opened: iso(now - 1.5 * DAY) }),
  "taken",
);

check("another student can't close it", await close(KOFI), "gone");
check("it can't close before it opened", await close(AMA, { closed: iso(now - DAY) }), "clock");
check("nor tomorrow", await close(AMA, { closed: iso(now + DAY) }), "clock");
check("nor with an endless profit", await close(AMA, { result: "Infinity" }), "odd");
check("it closes", await close(AMA), "ok");
check("a better result sent later", await close(AMA, { result: 5000 }), "ok");
check("changes nothing: still 2% of the balance", (await read(AMA))[0].result_pct, 2);
check(
  "a trade with no stop is recorded too",
  await open(KOFI, { trade: "k1", stop: null, risk: null }),
  "ok",
);

// ----------------------------------------------------------------- who reads what
const seen = async (who) => {
  const rows = await read(who);
  return typeof rows === "string" ? rows : rows.map((r) => r.student);
};
check("the mentor sees both students' trades", (await seen(MENTOR)).sort(), [AMA, KOFI]);
check("each student only their own", [await seen(AMA), await seen(KOFI)], [[AMA], [KOFI]]);
for (const who of [YAW, OTHER, STRANGER, null])
  check(`${WHO.get(who)} sees no trade`, refused(await seen(who)), true);
check(
  "the account, the balance and the money never leave",
  ["account_key", "trade_id", "balance", "pnl"].filter((k) => k in first),
  [],
);
await db.exec("update private.class_trades set changed_at = '2026-01-01'");
const left = async (row) => (await read(MENTOR, row.changed_at.toISOString(), row.id)).length;
const [p1, p2] = await read(MENTOR);
check(
  "pages go on where they stopped, also at the same moment",
  [await left(p1), await left(p2)],
  [1, 0],
);

// -------------------------------------------------------- Jaguar's own record of it
const standing = async () => (await read(MENTOR)).find((r) => r.student === AMA).standing;
check("not looked at yet", await standing(), "checking");
await db.query(
  `insert into public.trade_checks (user_id, account_key, trade_id, symbol, side, entry, size,
    opened_at, open_seen_at, exit, pnl, closed_at, close_seen_at, prices, result)
   values ($1, $2, 't1', 'EUR_USD', 'buy', 1.1, 2500, $3, $4, 1.12, 50, $5, $6, 'ok', 'ok')`,
  [AMA, ACCOUNT, opened, opened + MINUTE, closed, closed + MINUTE],
);
check("seen as it happened: proven", await standing(), "proven");
for (const [name, change, want] of [
  ["a made-up result is caught", "pnl = -50", "wrong"],
  ["a made-up exit is caught", "exit = 1.08", "wrong"],
  ["a made-up entry is caught", "entry = 1.095", "wrong"],
  ["a swapped side is caught", "side = 'sell'", "wrong"],
  ["a price that never was is caught", "prices = 'wrong'", "wrong"],
  ["typed in afterwards: late, not proven", "open_seen_at = null", "late"],
  ["seen ten minutes late", `open_seen_at = opened_at + ${10 * MINUTE}`, "late"],
  [
    "a day the record doesn't have",
    `opened_at = ${opened - DAY}, open_seen_at = ${opened - DAY}`,
    "late",
  ],
  ["prices that can't be looked up", "prices = 'unchecked'", "unchecked"],
  ["no verdict yet", "prices = null, result = null", "checking"],
]) {
  await db.exec(`begin; update public.trade_checks set ${change}`);
  check(name, await standing(), want);
  await db.exec("rollback");
}

// -------------------------------------------------------------- levels and photos
const place = (who, student, level, at) =>
  one(who, "select public.class_place($1, $2, $3, $4)", [CLASS, student, level, at]);
const myLevel = async () => {
  const rows = await as(AMA, "select level_id, level_at from public.class_members");
  return [rows[0].level_id, rows[0].level_at !== null];
};
check("the mentor puts a student on a level", await place(MENTOR, AMA, "b", iso(now)), true);
check("the student sees it", await myLevel(), ["b", true]);
await place(MENTOR, AMA, null, iso(now));
check("or finished them all", await myLevel(), [null, true]);
await place(MENTOR, AMA, "b", null);
check("and it can be undone", await myLevel(), [null, false]);
check("not someone still waiting", await place(MENTOR, YAW, "b", iso(now)), false);
for (const who of [AMA, OTHER])
  check(`${WHO.get(who)} can't`, refused(await place(who, AMA, "b", iso(now))), true);

const photo = (who, show) => one(who, "select public.class_show_photo($1, $2)", [CLASS, show]);
/** Whose photos this person may see. */
const photos = async (who) =>
  (await as(who, "select student from public.class_members where photo_at is not null")).map(
    (r) => r.student,
  );
check("no photo until they choose it", await photos(MENTOR), []);
await photo(AMA, true);
await photo(STRANGER, true);
check("then the mentor sees it, and no stranger's", await photos(MENTOR), [AMA]);
check("other students don't", await photos(KOFI), []);
const mentorPhoto = async () =>
  (await as(KOFI, "select photo from public.class_mine()"))[0].photo?.person ?? null;
await photo(KOFI, true);
check("a student can't switch on the mentor's", await mentorPhoto(), null);
await photo(MENTOR, true);
check("the mentor can", await mentorPhoto(), MENTOR);
const looked = await one(STRANGER, "select public.class_look($1)", [link]);
check("the join page shows it too", looked.photo.person, MENTOR);
await photo(AMA, false);
check("and anyone can take theirs back", await photos(MENTOR), [KOFI]);

// ------------------------------------------------------------------ going around it
for (const who of [AMA, MENTOR, null])
  for (const sql of [
    "select * from private.class_trades",
    "select * from private.class_tasks",
    "update private.class_trades set pnl = 9999",
    "delete from private.class_tasks",
    "update public.class_members set level_id = 'top'",
    "update public.class_members set photo_at = now()",
    "update public.classes set photo_at = now()",
    `select private.in_class('${CLASS}')`,
    "select private.class_task_problem('{}')",
  ])
    check(`${WHO.get(who)} refused: ${sql.slice(0, 52)}`, refused(await as(who, sql)), true);
check(
  "the mentor can't read a student's checks",
  await as(MENTOR, "select * from public.trade_checks"),
  [],
);
for (const f of [
  `class_tasks_read('${CLASS}')`,
  `class_task_cancel('${CLASS}', '${TASK}')`,
  "class_trade_close('a', 'b', 1, 1, now())",
  `class_trades_read('${CLASS}')`,
  `class_place('${CLASS}', '${AMA}', 'b', now())`,
  `class_show_photo('${CLASS}', true)`,
  "class_mine()",
])
  check(
    `not signed in can't call ${f.split("(")[0]}`,
    refused(await as(null, `select public.${f}`)),
    true,
  );

// ----------------------------------------------------------------- leaving, ending
await one(KOFI, "select public.class_leave($1)", [CLASS]);
check("someone who leaves takes their photo", await photos(MENTOR), []);
check("the end of their open trade isn't shared", await close(KOFI, { trade: "k1" }), "gone");
check("nor a new trade", await open(KOFI, { trade: "k2" }), "gone");
check("and they can't read the class", refused(await seen(KOFI)), true);
check("the mentor keeps what was already made", (await seen(MENTOR)).length, 2);
await one(MENTOR, "select public.class_decide($1, $2, false)", [CLASS, AMA]);
check("a removed student can't send trades", await open(AMA, { trade: "t2" }), "gone");
await as(MENTOR, "select public.class_delete($1)", [CLASS]);
const { rows } = await db.query(`select
  (select count(*)::int from private.class_trades) trades,
  (select count(*)::int from private.class_tasks) tasks,
  (select count(*)::int from public.trade_checks) checks`);
check("deleting the class leaves the student's own record alone", rows[0], {
  trades: 0,
  tasks: 1, // the other mentor's
  checks: 1,
});

console.log(failed ? `\n${failed} of ${checks} WRONG` : `\nAll good, ${checks} checks`);
process.exit(failed ? 1 : 0);
