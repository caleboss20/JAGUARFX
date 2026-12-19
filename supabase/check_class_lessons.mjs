/**
 * Runs the order types and lessons migration on a throwaway database in memory, on top
 * of the files it needs, and plays each person in turn: mentor, students, strangers. It
 * never connects to anything.
 *
 *   node supabase/check_class_lessons.mjs <folder where @electric-sql/pglite is installed>
 *
 * Run check_class_trades.mjs with migrations/20261219140000_class_lessons.sql too: the old promises must
 * still hold with this on top. PGlite is one connection, so two people asking at the very
 * same moment can't be tried here.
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
await db.exec(
  readFileSync(
    new URL(process.argv[3] ?? "./migrations/20261219140000_class_lessons.sql", import.meta.url),
    "utf8",
  ),
);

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
const [MENTOR, OTHER, AMA, KOFI, YAW, STRANGER] = [1, 2, 3, 4, 5, 6].map(id);
const [CLASS, THEIRS, MARK, TRADE, LATER, DONE] = [100, 200, 301, 302, 303, 304].map(id);
// A later file on top (migrations/20261219160000_class_trust.sql): teaching then needs a registration.
if (process.argv[4]) await db.exec(readFileSync(new URL(process.argv[4], import.meta.url), "utf8"));
for (const n of [1, 2, 3, 4, 5, 6]) await db.query("insert into auth.users values ($1)", [id(n)]);
if (process.argv[4])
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

const MINUTE = 60_000;
const DAY = 86_400_000;
const now = Date.now();
const iso = (t) => new Date(t).toISOString();

// ------------------------------------------------------- two classes, and students
const settings = {
  name: "Structure class",
  mentorName: "Ama",
  approveStudents: true,
  startingBalance: 2500,
  maxStudents: 9,
  inviteDays: 30,
};
const save = (who, cls, change = {}) =>
  one(who, "select public.class_save($1, $2)", [cls, JSON.stringify({ ...settings, ...change })]);
check("a class can be saved as before", await save(MENTOR, CLASS), "");
check(
  "and with a rule about order types",
  await save(MENTOR, CLASS, { orderTypes: ["limit"] }),
  "",
);
for (const [what, orderTypes] of Object.entries({
  "an order type that isn't one": ["fast"],
  "an empty list of them": [],
  "a word instead of a list": "limit",
}))
  check(`refuses ${what}`, /orderTypes/.test(await save(MENTOR, CLASS, { orderTypes })), true);
check(
  "still refuses an unknown setting",
  /unknown/.test(await save(MENTOR, CLASS, { owner: 1 })),
  true,
);
await save(OTHER, THEIRS);
const [{ link, code }] = await as(MENTOR, "select * from public.class_new_invite($1)", [CLASS]);
const card = await one(STRANGER, "select public.class_look($1)", [link]);
check("a student sees the order rule before joining", card.card.orderTypes, ["limit"]);
for (const who of [AMA, KOFI, YAW])
  await as(who, "select public.class_join($1, $2, 'Student')", [link, code]);
for (const who of [AMA, KOFI])
  await as(MENTOR, "select public.class_decide($1, $2, true)", [CLASS, who]);
await db.exec("update public.class_members set decided_at = now() - interval '3 days'");

// -------------------------------------------------------------------- assignments
const task = {
  title: "Find the break of structure",
  symbol: "EUR_USD",
  trades: 1,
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
const add = (taskId, change = {}) =>
  one(MENTOR, "select public.class_task_add($1, $2, $3)", [
    CLASS,
    taskId,
    JSON.stringify({ ...task, ...change }),
  ]);
check("an assignment to mark a chart", await add(MARK, { practice: "mark" }), "");
check(
  "one with limit orders only, as a must",
  await add(TRADE, { orderTypes: ["limit", "stop"], strict: ["order", "risk"] }),
  "",
);
await add(LATER, { practice: "mark", startsAt: now + DAY, dueAt: now + 3 * DAY });
await add(DONE, { practice: "mark", startsAt: now - 9 * DAY, dueAt: now - DAY });
for (const [what, change] of Object.entries({
  "a must about orders that names none": { strict: ["order"] },
  "a must that isn't a rule": { strict: ["everything"], orderTypes: ["limit"] },
  "a kind of practice that isn't one": { practice: "sing" },
  "half a trade, as before": { trades: 1.5 },
  "a web address in the title, as before": { title: "see evil.com" },
  "a past chart with candles, as before": { chart: { candles: [] } },
}))
  check(`refuses ${what}`, /check this setting/.test(await add(id(398), change)), true);

// --------------------------------------------------------------- order types on trades
const trade = {
  task: TRADE,
  account: "jaguar-paper-v1:class",
  trade: "t1",
  market: "EUR_USD",
  way: "buy",
  setup: null,
  entry: 1.1,
  stop: 1.09,
  target: 1.13,
  risk: 25,
  balance: 2500,
  opened: iso(now - 30 * MINUTE),
  replies: "[]",
};
const open = (who, change = {}, kind) => {
  const values = Object.values({ ...trade, ...change });
  if (kind !== undefined) values.push(kind);
  return one(
    who,
    `select public.class_trade_open(${values.map((_, i) => `$${i + 1}`).join(", ")})`,
    values,
  );
};
const read = (who) => as(who, "select * from public.class_trades_read($1)", [CLASS]);
check("a limit order is told", await open(AMA, {}, "limit"), "ok");
check("sent again as a market order is fine", await open(AMA, {}, "market"), "ok");
check("and changed nothing", (await read(MENTOR))[0].order_type, "limit");
check("an app that doesn't say still works", await open(AMA, { trade: "t2" }), "ok");
check(
  "and is never guessed",
  (await read(AMA)).find((t) => t.entry && !t.order_type)?.order_type,
  null,
);
check("nor filled in later", await open(AMA, { trade: "t2" }, "stop"), "ok");
check(
  "once sent without it, it stays without it",
  (await read(MENTOR)).map((t) => t.order_type).sort(),
  ["limit", null],
);
check("an order type that isn't one", await open(AMA, { trade: "t3" }, "fast"), "odd");
check("no trades for an assignment to mark", await open(AMA, { task: MARK, trade: "t4" }), "gone");
check("a stranger can't report one", await open(STRANGER, { trade: "x" }, "limit"), "gone");
check("nobody can't", refused(await open(null, { trade: "x" }, "limit")), true);
check("the mentor still gets no balance", "balance" in (await read(MENTOR))[0], false);
check("another student sees none of it", (await read(KOFI)).length, 0);
check("another mentor can't look", refused(await read(OTHER)), true);
check(
  "the old function can't be called around the new one",
  refused(
    await one(
      AMA,
      "select private.class_trade_open_before_orders($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
      Object.values(trade),
    ),
  ),
  true,
);

// -------------------------------------------------------------------------- lessons
const plain = {
  symbol: "EUR_USD",
  interval: "15m",
  until: now - 5 * DAY,
  drawings: [],
  indicators: [],
};
const line = { id: "a", type: "hline", a: { time: 1, price: 1.1 }, color: "#b35c00", text: "BOS" };
const marked = { ...plain, drawings: [line], indicators: [{ name: "EMA", length: 50 }] };
const words = "Price breaks the last high.\n\nThat is the break of structure.";
const lesson = (who, taskId, change = {}) => {
  const l = { words, example: marked, practice: plain, answer: marked, ...change };
  const json = (v) => (v === null ? null : JSON.stringify(v));
  return one(who, "select public.class_lesson_save($1, $2, $3, $4, $5)", [
    taskId,
    l.words,
    json(l.example),
    json(l.practice),
    json(l.answer),
  ]);
};
const look = async (who, taskId) => {
  const rows = await as(who, "select * from public.class_lesson_read($1)", [taskId]);
  return typeof rows === "string" ? rows : rows[0];
};
check("the mentor writes a lesson", await lesson(MENTOR, MARK), "");
for (const who of [OTHER, AMA, STRANGER, null])
  check(`${WHO.get(who)} can't`, refused(await lesson(who, MARK)), true);
check("nor for an assignment that isn't there", refused(await lesson(MENTOR, id(999))), true);
check(
  "a lesson of words alone, for trades",
  await lesson(MENTOR, TRADE, { example: null, practice: null, answer: null }),
  "",
);
check("trades have no chart to mark", /practice/.test(await lesson(MENTOR, TRADE)), true);
check(
  "marking needs a chart",
  /practice/.test(await lesson(MENTOR, MARK, { practice: null, answer: null })),
  true,
);
check(
  "the answer is on the same chart",
  /answer/.test(await lesson(MENTOR, MARK, { answer: { ...marked, symbol: "BTCUSDT" } })),
  true,
);
for (const [what, bad] of Object.entries({
  "a web address in a drawing": { ...marked, drawings: [{ ...line, text: "go to evil.com" }] },
  "a picture hidden in a drawing": {
    ...marked,
    drawings: [{ ...line, text: "data:" + "A".repeat(500) }],
  },
  "a hidden character in a drawing": { ...marked, drawings: [{ ...line, text: "B\u202EOS" }] },
  "a field name with odd characters": { ...marked, drawings: [{ ...line, "<img onerror>": 1 }] },
  "a drawing that isn't one": { ...marked, drawings: ["x"] },
  "101 drawings": { ...marked, drawings: Array(101).fill(line) },
  "21 indicators": { ...marked, indicators: Array(21).fill({ name: "EMA" }) },
  "an unknown part": { ...marked, candles: [1, 2] },
  "a timeframe that isn't one": { ...marked, interval: "soon" },
  "a market with odd characters": { ...marked, symbol: "EUR'; drop" },
  "a moment in the year 9999": { ...marked, until: 253402300799000 },
  "a huge chart": { ...marked, drawings: [{ ...line, p: Array(40000).fill(1) }] },
  "a list instead of a chart": [],
}))
  check(`refuses ${what}`, /example/.test(await lesson(MENTOR, MARK, { example: bad })), true);
for (const [what, bad] of Object.entries({
  "no words": "",
  "words with a web address": "read www.evil.org",
  "3,001 letters": "x".repeat(3001),
  "a hidden character in the words": "a\u202Eb",
}))
  check(`refuses ${what}`, /words/.test(await lesson(MENTOR, MARK, { words: bad })), true);

// ----------------------------------------------------------------- who sees what, when
const seen = await look(AMA, MARK);
check("a student reads the words, line breaks kept", seen.words, words);
check("and the example and the chart to mark", [seen.example, seen.practice], [marked, plain]);
check(
  "but not the mentor's answer yet, only that there is one",
  [seen.answer, seen.has_answer],
  [null, true],
);
check("the mentor sees the answer", (await look(MENTOR, MARK)).answer, marked);
for (const who of [YAW, OTHER, STRANGER, null])
  check(`${WHO.get(who)} can't read it`, refused(await look(who, MARK)), true);
await lesson(MENTOR, LATER);
check("nor a student before it starts", refused(await look(AMA, LATER)), true);

// ---------------------------------------------------------------------------- marks
const send = (who, taskId, chart = marked, note = "Broke here") =>
  one(who, "select public.class_marks_send($1, $2, $3)", [taskId, JSON.stringify(chart), note]);
const marks = (who, taskId) => as(who, "select * from public.class_marks_read($1)", [taskId]);
await lesson(MENTOR, DONE);
check("too early", await send(AMA, LATER), "early");
check("too late", await send(AMA, DONE), "late");
check("nothing marked", await send(AMA, MARK, plain), "empty");
check("another chart", await send(AMA, MARK, { ...marked, interval: "1h" }), "odd");
check(
  "a web address in the marks",
  await send(AMA, MARK, { ...marked, drawings: [{ ...line, text: "evil.com" }] }),
  "odd",
);
check("a web address in the note", await send(AMA, MARK, marked, "see evil.com"), "text");
check("an assignment without a chart to mark", await send(AMA, TRADE), "gone");
for (const who of [YAW, STRANGER, MENTOR])
  check(`${WHO.get(who)} can't send marks`, await send(who, MARK), "gone");
check("nobody can't", refused(await send(null, MARK)), true);
check("still no answer after failed tries", (await look(AMA, MARK)).answer, null);
check("a student sends their marks", await send(AMA, MARK), "ok");
check("now they see the mentor's answer", (await look(AMA, MARK)).answer, marked);
check("another student still doesn't", (await look(KOFI, MARK)).answer, null);
const other = { ...marked, drawings: [{ ...line, text: "copied" }] };
check("they can't send again after seeing it", await send(AMA, MARK, other), "sent");
check("and the first marks stayed", (await marks(MENTOR, MARK))[0].chart, marked);
await send(KOFI, MARK, other, "");
check("the mentor sees everyone's", (await marks(MENTOR, MARK)).length, 2);
check(
  "a student only their own",
  (await marks(AMA, MARK)).map((m) => m.student),
  [AMA],
);
for (const who of [YAW, OTHER, STRANGER, null])
  check(`${WHO.get(who)} sees no marks`, refused(await marks(who, MARK)), true);
check(
  "the mentor can still fix the words",
  await lesson(MENTOR, MARK, { words: "Clearer now." }),
  "",
);
check(
  "but not the chart students marked",
  /already marked/.test(
    await lesson(MENTOR, MARK, { practice: { ...plain, interval: "1h" }, answer: null }),
  ),
  true,
);
check("nor the answer", /already marked/.test(await lesson(MENTOR, MARK, { answer: null })), true);

// ------------------------------------------------------------------------ the tables
for (const table of ["private.class_lessons", "private.class_marks", "private.class_trades"])
  for (const who of [MENTOR, AMA, null])
    check(
      `${WHO.get(who)} can't read ${table} itself`,
      refused(await as(who, `select * from ${table}`)),
      true,
    );

// ------------------------------------------------------------------- leaving, the end
await as(KOFI, "select public.class_leave($1)", [CLASS]);
check("someone who left can't read the lesson", refused(await look(KOFI, MARK)), true);
check("the mentor keeps what they sent", (await marks(MENTOR, MARK)).length, 2);
await db.query("delete from auth.users where id = $1", [KOFI]);
check("a deleted account takes its marks along", (await marks(MENTOR, MARK)).length, 1);
await as(MENTOR, "select public.class_delete($1)", [CLASS]);
const { rows } = await db.query(`select
  (select count(*)::int from private.class_lessons) lessons,
  (select count(*)::int from private.class_marks) marks`);
check("deleting the class takes its lessons and marks", rows[0], { lessons: 0, marks: 0 });

console.log(failed ? `\n${failed} of ${checks} WRONG` : `\nAll good, ${checks} checks`);
process.exit(failed ? 1 : 0);
