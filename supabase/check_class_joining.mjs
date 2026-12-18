/**
 * Runs the class joining migration on a throwaway database in memory and plays each
 * person in turn: what they can read, and what they are refused. It never
 * connects to anything.
 *
 *   node supabase/check_class_joining.mjs <folder where @electric-sql/pglite is installed>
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
// Supabase gives its app roles everything on new tables and functions, so the file has to take it away.
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema extensions; create schema vault; create schema private;
  grant usage on schema public, auth, extensions to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table vault.secrets (name text unique, secret text);
  create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(s text, n text, d text) returns void language sql as
    $$ insert into vault.secrets values (n, s) $$;
`);
await db.exec(
  readFileSync(new URL("./migrations/20261218150000_class_joining.sql", import.meta.url), "utf8"),
);

let failed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(ok ? "ok   " : "WRONG", name, ok ? "" : `got ${JSON.stringify(got)}`);
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [MENTOR, OTHER, AMA, KOFI, EFUA, YAW, STRANGER] = [1, 2, 3, 4, 5, 6, 7].map(id);
const CLASS = id(100);
const THEIRS = id(200);
for (const n of [1, 2, 3, 4, 5, 6, 7])
  await db.query("insert into auth.users values ($1)", [id(n)]);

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

const settings = {
  name: "London class",
  mentorName: "Ama",
  about: "",
  language: "en",
  markets: [],
  strategies: [],
  questions: ["Why now?"],
  startingBalance: 2500,
  lessons: { days: [0], time: "18:00" },
  levels: [{ id: "a", name: "Small", task: "", goal: "own" }],
  approveStudents: true,
  maxStudents: 2,
  inviteDays: 30,
  maxRiskPct: 1,
  needStop: true,
  minReward: 2,
  hours: null,
  side: null,
  countBroken: true,
  strict: ["reward"],
  maxTradesPerDay: null,
  maxDailyLossPct: null,
  timeZone: "Africa/Accra",
};
const save = (who, cls, change = {}) =>
  one(who, "select public.class_save($1, $2)", [cls, JSON.stringify({ ...settings, ...change })]);
const join_ = (who, link, code, name = "Student") =>
  one(who, "select public.class_join($1, $2, $3)", [link, code, name]);
const decide = (who, student, yes) =>
  one(who, "select public.class_decide($1, $2, $3)", [CLASS, student, yes]);

// ------------------------------------------------------------------ the mentor
check("a mentor makes a class", await save(MENTOR, CLASS), "");
check("another mentor makes theirs", await save(OTHER, THEIRS), "");
check("nobody signed in can't make one", refused(await save(null, id(300))), true);
check(
  "another mentor can't change it",
  refused(await save(OTHER, CLASS, { name: "Mine now" })),
  true,
);
for (const [what, change] of Object.entries({
  "a web address in the name": { name: "go to evil.com" },
  "a web address inside a level": { levels: [{ name: "x", task: "see www.evil.org" }] },
  "a hidden character": { mentorName: "Am\u202Ea" },
  "an unknown setting": { owner: OTHER },
  "a limit of 5000 students": { maxStudents: 5000 },
  "a balance that is text": { startingBalance: "2500" },
  "an invite of 9999 days": { inviteDays: 9999 },
  "20,000 letters": { questions: ["x".repeat(20001)] },
}))
  check(`refuses ${what}`, /check this setting/.test(await save(MENTOR, CLASS, change)), true);

const [{ link, code }] = await as(MENTOR, "select * from public.class_new_invite($1)", [CLASS]);
check("the link is 32 characters", /^[0-9a-f]{32}$/.test(link), true);
check("the code is easy to read out", /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(code), true);
check(
  "another mentor can't make an invite",
  refused(await as(OTHER, "select * from public.class_new_invite($1)", [CLASS])),
  true,
);
const kept = JSON.stringify(
  (
    await db.query(
      "select encode(link_hash,'escape') l, encode(code_hash,'escape') c from private.class_invites",
    )
  ).rows,
);
check("only hashes are stored", kept.includes(link) || kept.includes(code), false);

// --------------------------------------------------------------------- joining
const look = await one(STRANGER, "select public.class_look($1)", [link]);
check(
  "the link shows the class",
  [look.card.name, look.mine, look.status],
  ["London class", false, null],
);
check(
  "but not its limits",
  ["maxStudents", "inviteDays"].some((k) => k in look.card),
  false,
);
check("a wrong link shows nothing", await one(STRANGER, "select public.class_look('abc')"), null);
check(
  "not signed in sees nothing",
  refused(await one(null, "select public.class_look($1)", [link])),
  true,
);
check("a wrong link can't join", await join_(AMA, "abc", code), "ended");
check("a name with a web address", await join_(AMA, link, code, "evil.com"), "name");
check("the mentor can't join their own", await join_(MENTOR, link, code), "own");
check("the right code waits for the mentor", await join_(AMA, link, code, "Ama S"), "waiting");
check(
  "small letters, no dash, still right",
  await join_(KOFI, link, code.replace("-", "").toLowerCase()),
  "waiting",
);
check("asking twice changes nothing", await join_(AMA, link, "WRONG"), "waiting");
for (let i = 1; i <= 5; i += 1)
  check(`wrong code ${i}`, await join_(STRANGER, link, "AAAA-AAAA"), "wrong");
check("then locked, even with the right code", await join_(STRANGER, link, code), "locked");
check(
  "the mentor sees the wrong codes",
  await one(MENTOR, "select public.class_wrong_codes($1)", [CLASS]),
  5,
);
check(
  "a stranger can't",
  refused(await one(STRANGER, "select public.class_wrong_codes($1)", [CLASS])),
  true,
);
await db.exec("update private.class_tries set tried_at = now() - interval '61 minutes'");
check("after an hour they can try again", await join_(STRANGER, link, "AAAA-AAAA"), "wrong");

// ------------------------------------------------------------------- approving
check("a student can't approve themselves", refused(await decide(AMA, AMA, true)), true);
check("another mentor can't approve", refused(await decide(OTHER, AMA, true)), true);
check("the mentor lets Ama in", await decide(MENTOR, AMA, true), "ok");
check("and refuses Kofi", await decide(MENTOR, KOFI, false), "ok");
check("someone who never asked", await decide(MENTOR, YAW, true), "gone");
check("Kofi can't ask again", await join_(KOFI, link, code), "refused");
check("Efua waits", await join_(EFUA, link, code), "waiting");
check("Yaw waits", await join_(YAW, link, code), "waiting");
check("Efua takes the last place", await decide(MENTOR, EFUA, true), "ok");
check("Yaw finds it full", await decide(MENTOR, YAW, true), "full");
check("a stranger finds it full", await join_(STRANGER, link, code), "full");

// ------------------------------------------------------------- who reads what
const members = "select student from public.class_members order by student";
const students = async (who) => {
  const rows = await as(who, members);
  return typeof rows === "string" ? rows : rows.map((r) => r.student);
};
check("the mentor sees all four", await students(MENTOR), [AMA, KOFI, EFUA, YAW]);
check("another mentor sees nobody", await students(OTHER), []);
check("a student sees only their own place", await students(AMA), [AMA]);
check("a refused student too", await students(KOFI), [KOFI]);
check("a stranger sees nobody", await students(STRANGER), []);
check("not signed in is refused", refused(await students(null)), true);
const classes = async (who) => (await as(who, "select id from public.classes")).map((r) => r.id);
check(
  "each mentor reads their own class",
  [await classes(MENTOR), await classes(OTHER)],
  [[CLASS], [THEIRS]],
);
for (const [name, who] of Object.entries({
  "let in": AMA,
  refused: KOFI,
  waiting: YAW,
  stranger: STRANGER,
}))
  check(`a student (${name}) can't read the class row`, await classes(who), []);
const mine = async (who) =>
  (await as(who, "select * from public.class_mine()")).map((r) => [r.class_id, r.status]);
check("Ama's classes", await mine(AMA), [[CLASS, "in"]]);
check("Yaw's classes", await mine(YAW), [[CLASS, "waiting"]]);
check("a refused student has none", await mine(KOFI), []);

// ------------------------------------------------------------ going around it
for (const who of [AMA, MENTOR, null])
  for (const sql of [
    "update public.class_members set status = 'in'",
    "delete from public.class_members",
    `insert into public.class_members values ('${CLASS}', '${STRANGER}', 'x', 'in')`,
    "update public.classes set owner = auth.uid()",
    "truncate public.classes",
    "select * from private.class_invites",
    "select * from private.class_tries",
    "select * from vault.secrets",
    `select private.class_code_hash('${CLASS}', 'AAAA')`,
    `select private.class_by_link('${link}')`,
    `select private.own_class('${CLASS}')`,
  ])
    check(
      `${who === MENTOR ? "mentor" : who ? "student" : "nobody"} refused: ${sql.slice(0, 48)}`,
      refused(await as(who, sql)),
      true,
    );
for (const f of [
  "class_look('a')",
  "class_join('a','b','c')",
  "class_mine()",
  `class_leave('${CLASS}')`,
  `class_delete('${CLASS}')`,
  `class_new_invite('${CLASS}')`,
  `class_wrong_codes('${CLASS}')`,
  `class_decide('${CLASS}','${AMA}',true)`,
])
  check(
    `not signed in can't call ${f.split("(")[0]}`,
    refused(await as(null, `select public.${f}`)),
    true,
  );

// ----------------------------------------------------- leaving, new link, end
const leave = (who) => one(who, "select public.class_leave($1)", [CLASS]);
check("Ama leaves", await leave(AMA), null);
check("and has no class", await mine(AMA), []);
check("the mentor can't pull them back", await decide(MENTOR, AMA, true), "gone");
check(
  "leaving can't undo a refusal",
  [await leave(KOFI), await join_(KOFI, link, code)],
  [null, "refused"],
);
check("Yaw now fits", await decide(MENTOR, YAW, true), "ok");
check("Ama needs the code to come back", await join_(AMA, link, "AAAA-AAAA"), "wrong");
await save(MENTOR, CLASS, { maxStudents: 9, approveStudents: false });
check("with approval off they are in at once", await join_(AMA, link, code), "in");
const [next] = await as(MENTOR, "select * from public.class_new_invite($1)", [CLASS]);
check("a new invite ends the old link", await join_(STRANGER, link, code), "ended");
check("the old code fails on the new link", await join_(STRANGER, next.link, code), "wrong");
check("students inside stay", (await mine(YAW)).length, 1);
await db.exec("update private.class_invites set made_at = now() - interval '31 days'");
check("the invite ends after its days", await join_(STRANGER, next.link, next.code), "ended");
await save(MENTOR, CLASS, { maxStudents: 9, inviteDays: null });
check("unless it has no end", await join_(STRANGER, next.link, next.code), "waiting");
check(
  "another mentor can't delete it",
  refused(await one(OTHER, "select public.class_delete($1)", [CLASS])),
  true,
);
check("the mentor can", await one(MENTOR, "select public.class_delete($1)", [CLASS]), "");
check(
  "and nothing of it is left",
  (
    await db.query(`select
  (select count(*)::int from public.class_members) m, (select count(*)::int from private.class_invites) i,
  (select count(*)::int from private.class_tries) t, (select count(*)::int from public.classes) c`)
  ).rows[0],
  { m: 0, i: 0, t: 0, c: 1 },
);

console.log(failed ? `\n${failed} WRONG` : "\nAll good");
process.exit(failed ? 1 : 0);
