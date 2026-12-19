/**
 * Runs the change for corrected charts on a throwaway database in memory, on top of the files it
 * needs, and plays each person in turn. It never connects to anything.
 *
 *   node supabase/check_class_corrected_charts.mjs <folder where @electric-sql/pglite is installed>
 *
 * Run the trades, lessons, trust and posts checks too after changing anything they share.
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
  alter default privileges in schema private grant all on tables to anon, authenticated;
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
  "./migrations/20261219200000_class_posts.sql",
  process.argv[3] ?? "./migrations/20261219230000_class_corrected_charts.sql",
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

// ------------------------------------------------------------------------- trades to work on
const [TASK, THEIR_TASK] = [301, 302].map(id);
const task = {
  title: "Two trades",
  symbol: "EUR_USD",
  trades: 2,
  startsAt: now - DAY,
  dueAt: now + 6 * DAY,
  questions: [],
  chart: null,
  maxRiskPct: null,
  maxDailyLossPct: null,
  maxTradesPerDay: null,
  needStop: false,
  minReward: null,
  hours: null,
  side: null,
  orderTypes: null,
  strict: [],
  countBroken: true,
  timeZone: "UTC",
};
for (const [who, cls, t] of [
  [MENTOR, CLASS, TASK],
  [OTHER, THEIRS, THEIR_TASK],
])
  check(
    "an assignment",
    await one(who, "select public.class_task_add($1, $2, $3)", [cls, t, JSON.stringify(task)]),
    "",
  );
const open = (who, trade, to = TASK) =>
  one(
    who,
    "select public.class_trade_open($1,'jaguar-paper-v1:c',$2,'EUR_USD','buy',null,1.1,1.09,1.13,25,2500,$3,'[]','limit')",
    [to, trade, iso(Date.now() - 60_000)],
  );
const close = (who, trade) =>
  one(who, "select public.class_trade_close('jaguar-paper-v1:c',$1,1.09,-25,$2)", [
    trade,
    iso(Date.now() - 1000),
  ]);
check(
  "trades",
  [await open(AMA, "done"), await open(AMA, "runs"), await open(KOFI, "his")],
  ["ok", "ok", "ok"],
);
const idOf = async (student, trade) =>
  (
    await db.query("select id from private.class_trades where student = $1 and trade_id = $2", [
      student,
      trade,
    ])
  ).rows[0].id;
const [DONE, RUNS, HIS] = [
  await idOf(AMA, "done"),
  await idOf(AMA, "runs"),
  await idOf(KOFI, "his"),
];

// ------------------------------------------------------------------------- the student's chart
const chart = (more = {}) => ({
  symbol: "EUR_USD",
  interval: "5m",
  until: now - 5000,
  drawings: [{ id: "a", type: "hline", a: { time: 1766000000, price: 1.1 } }],
  indicators: [],
  ...more,
});
const save = (who, trade, c) =>
  one(who, "select public.class_chart_save('jaguar-paper-v1:c', $1, $2)", [
    trade,
    JSON.stringify(c),
  ]);
const readChart = (who, trade) => one(who, "select public.class_chart_read($1)", [trade]);
check("no chart yet", await readChart(AMA, DONE), null);
check("a student keeps the chart of a running trade", await save(AMA, "done", chart()), "ok");
const drawn = chart({ interval: "15m" });
check("and may still change it", await save(AMA, "done", drawn), "ok");
check("closed", await close(AMA, "done"), "ok");
check("after the close it stays as it was", await save(AMA, "done", chart()), "kept");
check(
  "the mentor and the student read the honest one",
  [(await readChart(MENTOR, DONE)).interval, (await readChart(AMA, DONE)).interval],
  ["15m", "15m"],
);
check("his trade closes without a chart", await close(KOFI, "his"), "ok");
check("a first one that comes late is taken", await save(KOFI, "his", chart()), "ok");
await db.query("delete from private.class_trade_charts where trade = $1", [HIS]);
await db.query(
  "update private.class_trades set closed_at = now() - interval '8 days' where id = $1",
  [HIS],
);
check("but not after a week", await save(KOFI, "his", chart()), "late");
for (const [why, bad] of [
  ["another market", chart({ symbol: "BTCUSDT" })],
  ["next week", chart({ until: now + 7 * DAY })],
  ["a web address in a label", chart({ drawings: [{ text: "go to evil.com" }] })],
  ["a field nobody knows", chart({ extra: 1 })],
  ["too many drawings", chart({ drawings: Array(101).fill({}) })],
  ["not a chart", "hello"],
])
  check(`no chart of ${why}`, await save(AMA, "runs", bad), "odd");
check("nobody saves a chart on somebody else's trade", await save(KOFI, "done", chart()), "gone");
check("nobody at all isn't even asked", refused(await save(null, "done", chart())), true);
for (const who of [OTHER, KOFI, YAW, STRANGER, null])
  check(
    `${WHO.get(who) ?? "another student"} can't see her chart`,
    refused(await readChart(who, DONE)),
    true,
  );

// ------------------------------------------------------------------------- correcting
const NOTES = [
  { words: "Here, after the close. \u{1F44D}\nNot before.", at: now - DAY, price: 1.095 },
];
const fix = (who, f = {}) =>
  one(who, "select public.class_fix_send($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [
    f.id,
    f.trade ?? DONE,
    f.words ?? "The idea was right. The entry was early.",
    JSON.stringify(f.chart ?? chart()),
    f.side ?? "buy",
    f.entry ?? 1.095,
    f.stop === undefined ? 1.09 : f.stop,
    f.target === undefined ? 1.12 : f.target,
    JSON.stringify(f.notes ?? NOTES),
    f.everyone === undefined ? false : f.everyone,
    f.students ?? [AMA],
  ]);
const list = (who, cls = CLASS) => as(who, "select * from public.class_fixes_read($1)", [cls]);
const openFix = (who, f) => one(who, "select public.class_fix_read($1)", [f]);
const seen = (who, f, answer = null) =>
  one(who, "select public.class_fix_seen($1, $2)", [f, answer]);
const people = (who, f) => as(who, "select * from public.class_fix_people($1)", [f]);
const [FOR_AMA, FOR_ALL, FOR_KOFI] = [401, 402, 403].map(id);

check("the mentor sends one to the student", await fix(MENTOR, { id: FOR_AMA }), "ok");
check(
  "sent twice is one",
  [await fix(MENTOR, { id: FOR_AMA }), (await list(MENTOR)).length],
  ["ok", 1],
);
check(
  "it counts as having looked at the trade",
  (
    await db.query("select reviewed_at is not null ok from private.class_trades where id = $1", [
      DONE,
    ])
  ).rows[0].ok,
  true,
);
const hers = await openFix(AMA, FOR_AMA);
check(
  "she gets the whole thing",
  [hers.trade, hers.entry, hers.stop, hers.target, hers.notes, hers.chart.symbol],
  [DONE, 1.095, 1.09, 1.12, NOTES, "EUR_USD"],
);
check("her own chart didn't change", (await readChart(AMA, DONE)).interval, "15m");
check(
  "another student doesn't know it exists",
  [await list(KOFI), refused(await openFix(KOFI, FOR_AMA))],
  [[], true],
);

check(
  "one for the whole class",
  await fix(MENTOR, { id: FOR_ALL, everyone: true, students: [] }),
  "ok",
);
const his = await openFix(KOFI, FOR_ALL);
check(
  "the others can open it, and aren't told whose trade it was",
  [
    his.words !== "",
    his.trade,
    (await list(KOFI)).map((f) => f.trade),
    JSON.stringify([his, await list(KOFI)]).includes(AMA),
  ],
  [true, null, [null], false],
);
check(
  "nor how many it went to",
  (await list(KOFI)).map((f) => [f.sent_to, f.seen_by, f.questions]),
  [[null, null, null]],
);
check(
  "she is told it is hers",
  (await list(AMA)).map((f) => f.trade),
  [DONE, DONE],
);
check(
  "one for a student whose trade it isn't",
  await fix(MENTOR, { id: FOR_KOFI, students: [KOFI] }),
  "ok",
);
check("she doesn't see that one", (await list(AMA)).length, 2);

for (const [why, change, want] of [
  ["a running trade", { trade: RUNS }, "open"],
  ["a web address", { words: "see evil.com" }, "text"],
  ["far too many words", { words: "x ".repeat(1200) }, "text"],
  ["a stop above a buy", { stop: 1.2 }, "levels"],
  ["a target under a buy", { target: 1.01 }, "levels"],
  ["a buy's stop on a sell", { side: "sell" }, "levels"],
  ["a side nobody knows", { side: "hold" }, "levels"],
  ["an entry of 0", { entry: 0, stop: null, target: null }, "levels"],
  ["an endless price", { entry: "Infinity", stop: null, target: null }, "levels"],
  ["a note without words", { notes: [{ words: "", at: now, price: 1 }] }, "notes"],
  ["a note in the future", { notes: [{ words: "a", at: now + DAY, price: 1 }] }, "notes"],
  ["a note without a price", { notes: [{ words: "a", at: now - 1 }] }, "notes"],
  ["a note with a web address", { notes: [{ words: "evil.com", at: now - 1, price: 1 }] }, "notes"],
  ["a note with more in it", { notes: [{ ...NOTES[0], html: "x" }] }, "notes"],
  ["11 notes", { notes: Array(11).fill(NOTES[0]) }, "notes"],
  ["notes that aren't a list", { notes: {} }, "notes"],
  ["another market", { chart: chart({ symbol: "BTCUSDT" }) }, "odd"],
  ["a chart of tomorrow", { chart: chart({ until: now + DAY }) }, "odd"],
  ["nobody", { students: [] }, "nobody"],
])
  check(`not with ${why}`, await fix(MENTOR, { id: id(450), ...change }), want);
check(
  "only to people in the class",
  [
    await fix(MENTOR, { id: id(450), students: [YAW] }),
    refused(await fix(MENTOR, { id: id(450), students: [AMA, STRANGER] })),
  ],
  ["nobody", true],
);
check(
  "no stop and no target is fine, and no words",
  await fix(MENTOR, { id: id(404), stop: null, target: null, words: "", notes: [] }),
  "ok",
);
check(
  "a sell has them the other way round",
  await fix(MENTOR, { id: id(405), side: "sell", stop: 1.1, target: 1.05 }),
  "ok",
);
for (const who of [OTHER, AMA, KOFI, YAW, STRANGER, null])
  check(
    `${WHO.get(who) ?? "another student"} can't send one`,
    refused(await fix(who, { id: id(451) })),
    true,
  );
await db.query("delete from private.class_fixes where id = any($1)", [[id(404), id(405)]]);

// ------------------------------------------------------------------------- answering
check("she opens it", await seen(AMA, FOR_AMA), true);
check("and has a question", await seen(AMA, FOR_AMA, "question"), true);
check(
  "opening it again keeps the answer",
  [await seen(AMA, FOR_AMA), (await list(AMA)).find((f) => f.id === FOR_AMA).answer],
  [true, "question"],
);
check("he opens the one for everyone", await seen(KOFI, FOR_ALL, "got it"), true);
check("but can't answer hers", await seen(KOFI, FOR_AMA, "got it"), false);
check("the mentor can't answer for them", await seen(MENTOR, FOR_AMA, "got it"), false);
check("an answer nobody knows", refused(await seen(AMA, FOR_AMA, "call me")), true);
const told = (await list(MENTOR)).find((f) => f.id === FOR_AMA);
check(
  "the mentor sees who",
  [
    told.sent_to,
    told.seen_by,
    told.questions,
    (await people(MENTOR, FOR_AMA)).map((p) => [p.student, p.answer]),
  ],
  [1, 1, 1, [[AMA, "question"]]],
);
check(
  "and how many of the class",
  (({ sent_to, seen_by }) => [sent_to, seen_by])(
    (await list(MENTOR)).find((f) => f.id === FOR_ALL),
  ),
  [2, 1],
);
for (const who of [OTHER, AMA, KOFI, STRANGER, null])
  check(
    `${WHO.get(who) ?? "another student"} can't see who answered`,
    refused(await people(who, FOR_ALL)),
    true,
  );
for (const who of [OTHER, YAW, STRANGER, null])
  check(
    `${WHO.get(who)} reads nothing`,
    [refused(await list(who)), refused(await openFix(who, FOR_ALL))],
    [true, true],
  );

// ------------------------------------------------------------------------- taking back, leaving, stopping
const remove = (who, f) => one(who, "select public.class_fix_remove($1)", [f]);
for (const who of [OTHER, AMA, STRANGER, null])
  check(`${WHO.get(who)} can't take it back`, refused(await remove(who, FOR_ALL)), true);
check(
  "the mentor can, once",
  [await remove(MENTOR, FOR_ALL), await remove(MENTOR, FOR_ALL)],
  [true, false],
);
check(
  "then nobody opens it, and a copy stays",
  [
    refused(await openFix(KOFI, FOR_ALL)),
    (await list(AMA)).length,
    await seen(KOFI, FOR_ALL),
    (await db.query("select words <> '' ok from private.class_fixes where id = $1", [FOR_ALL]))
      .rows[0].ok,
  ],
  [true, 1, false, true],
);
await db.query("update private.mentors set standing = 'stopped' where person = $1", [MENTOR]);
check(
  "a stopped mentor sends nothing and students no longer see theirs",
  [refused(await fix(MENTOR, { id: id(452) })), (await list(AMA)).length],
  [true, 0],
);
await db.query("update private.mentors set standing = 'verified' where person = $1", [MENTOR]);
await one(AMA, "select public.class_leave($1)", [CLASS]);
check(
  "someone who left reads nothing",
  [refused(await list(AMA)), refused(await readChart(AMA, DONE))],
  [true, true],
);
check("and gets nothing new", await fix(MENTOR, { id: id(453) }), "nobody");

// ------------------------------------------------------------------------- limits
await db.query(
  `insert into private.class_fixes (id, class_id, trade, words, chart, side, entry, notes, everyone)
   select gen_random_uuid(), $1, $2, '', $3, 'buy', 1, '[]', true from generate_series(1, 50)`,
  [CLASS, DONE, JSON.stringify(chart())],
);
check("50 a day", await fix(MENTOR, { id: id(454), students: [KOFI] }), "today");
await db.query("update private.class_fixes set made_at = now() - interval '2 days'");
await db.query(
  `insert into private.class_fixes (id, class_id, trade, words, chart, side, entry, notes, everyone, made_at)
   select gen_random_uuid(), $1, $2, '', $3, 'buy', 1, '[]', true, now() - n * interval '1 hour' from generate_series(48, 2047) n`,
  [
    CLASS,
    DONE,
    JSON.stringify(
      chart({ drawings: Array(100).fill({ id: "x", type: "trend", note: "y".repeat(150) }) }),
    ),
  ],
);
check("2,000 in a class", await fix(MENTOR, { id: id(455), students: [KOFI] }), "full");
const began = performance.now();
const newest = await list(KOFI);
const took = Math.round(performance.now() - began);
check(
  `the newest 200 of 2,000 come in time (${took} ms), without their charts`,
  [newest.length, took < 1500, "chart" in newest[0]],
  [200, true, false],
);

// ------------------------------------------------------------------------- the locks
for (const table of ["class_trade_charts", "class_fixes", "class_fix_people"])
  for (const who of [MENTOR, KOFI, null])
    check(
      `${WHO.get(who) ?? "another student"} can't touch private.${table}`,
      [
        refused(await as(who, `select * from private.${table}`)),
        refused(await as(who, `delete from private.${table}`)),
      ],
      [true, true],
    );
const inner = await db.query(`
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute'))
    or (n.nspname = 'public' and p.proname like 'class\\_%' and has_function_privilege('anon', p.oid, 'execute'))`);
check("no inner function from outside, and nothing without signing in", inner.rows, []);
const unlocked = await db.query(`
  select p.proname from pg_proc p where p.proname ~ '^class_(fix|chart|notes|levels)' and
    (p.proconfig is null or not p.proconfig @> array['search_path=""'])`);
check("every new function has a fixed search path", unlocked.rows, []);
const bare = await db.query(`select relname from pg_class where relname in
  ('class_trade_charts','class_fixes','class_fix_people') and not relrowsecurity`);
check("row security is on", bare.rows, []);
const given =
  await db.query(`select c.relname from pg_class c, unnest(array['anon', 'authenticated']) r
  where c.relname in ('class_trade_charts','class_fixes','class_fix_people')
    and has_table_privilege(r, c.oid, 'select, insert, update, delete')`);
check("and the tables are given to nobody, whatever the closed schema does", given.rows, []);
await db.query("delete from auth.users where id = $1", [AMA]);
check(
  "a deleted account takes its chart and answers along; the lesson stays for the others",
  [
    (
      await db.query("select count(*)::int n from private.class_trade_charts where trade = $1", [
        DONE,
      ])
    ).rows[0].n,
    (
      await db.query("select count(*)::int n from private.class_fix_people where student = $1", [
        AMA,
      ])
    ).rows[0].n,
    (await db.query("select trade from private.class_fixes where id = $1", [FOR_KOFI])).rows,
  ],
  [0, 0, [{ trade: null }]],
);

console.log(failed ? `\n${failed} of ${checks} WRONG` : `\nAll good, ${checks} checks`);
process.exit(failed ? 1 : 0);
