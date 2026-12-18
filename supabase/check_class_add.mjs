/**
 * Runs the draft that lets a mentor add a student by hand on a throwaway database in
 * memory, on top of the files it needs, and plays each person in turn. It never
 * connects to anything.
 *
 *   node supabase/check_class_add.mjs <folder where @electric-sql/pglite is installed>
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
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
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

// The draft to check: another file can be given, to see that a broken one is caught.
const draft = process.argv[3] ?? new URL("./drafts/class_add_by_hand.sql", import.meta.url);
await db.exec(readFileSync(draft, "utf8"));

let failed = 0;
let checks = 0;
const check = (name, got, want) => {
  checks += 1;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(ok ? "ok   " : "WRONG", name, ok ? "" : `got ${JSON.stringify(got)}`);
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [MENTOR, OTHER, AMA, KOFI, FAKE, STRANGER] = [1, 2, 3, 4, 5, 6].map(id);
const [CLASS, THEIRS] = [100, 200].map(id);
/** FAKE signed up with Yaw's email and never proved it. */
for (const [who, email, proved] of [
  [MENTOR, "mentor@example.test", true],
  [OTHER, "other@example.test", true],
  [AMA, "ama@example.test", true],
  [KOFI, "kofi@example.test", true],
  [FAKE, "yaw@example.test", false],
  [STRANGER, "stranger@example.test", true],
])
  await db.query("insert into auth.users values ($1, $2, $3)", [
    who,
    email,
    proved ? new Date() : null,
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

const settings = {
  name: "London class",
  mentorName: "Ama",
  approveStudents: true,
  startingBalance: 2500,
  maxStudents: 2,
  inviteDays: 30,
};
const saveClass = (who, cls, change = {}) =>
  as(who, "select public.class_save($1, $2)", [cls, JSON.stringify({ ...settings, ...change })]);
await saveClass(MENTOR, CLASS);
await saveClass(OTHER, THEIRS);

const add = (who, email, cls = CLASS) => one(who, "select public.class_add($1, $2)", [cls, email]);
const undo = (who, email) => one(who, "select public.class_add_undo($1, $2)", [CLASS, email]);
const list = async (who) => {
  const rows = await as(who, "select * from public.class_added_list($1)", [CLASS]);
  return typeof rows === "string" ? rows : rows.map((r) => r.email).sort();
};
const places = async (who) => {
  const rows = await as(who, "select * from public.class_places()");
  return typeof rows === "string" ? rows : rows.map((r) => r.class_id);
};
const take = (who, name = "Student", cls = CLASS) =>
  one(who, "select public.class_take_place($1, $2)", [cls, name]);
const no = (who) => one(who, "select public.class_refuse_place($1)", [CLASS]);
const status = async (who) =>
  (await db.query("select status from public.class_members where student = $1", [who])).rows[0]
    ?.status;
const age = (days) =>
  db.query("update private.class_added set added_at = now() - make_interval(hours => $1)", [
    Math.round(days * 24),
  ]);

// ------------------------------------------------------------ who may do what
for (const who of [OTHER, AMA, STRANGER, null]) {
  const name = who === OTHER ? "another mentor" : who === AMA ? "a student" : (who ?? "nobody");
  check(`${name} can't add to this class`, refused(await add(who, "kofi@example.test")), true);
  check(`${name} can't read who was added`, refused(await list(who)), true);
  check(`${name} can't take a place back`, refused(await undo(who, "ama@example.test")), true);
}
for (const table of ["class_added", "class_adds"])
  for (const who of [MENTOR, AMA, null])
    check(
      `${table} can't be read directly by ${who ?? "nobody"}`,
      refused(await as(who, `select * from private.${table}`)),
      true,
    );
for (const call of ["class_add_lasts()", "my_email()"])
  check(`private.${call} is closed`, refused(await as(AMA, `select private.${call}`)), true);
check("someone not signed in has no places to see", refused(await places(null)), true);
check("and can't take one", refused(await take(null)), true);
check("or refuse one", refused(await no(null)), true);

// ------------------------------------------------------------------ the email
for (const bad of [
  null,
  "",
  "ama",
  "ama@",
  "@example.test",
  "ama@example",
  "a b@example.test",
  "ama@example.test, kofi@example.test",
  "ama@example.test\nBcc: x@y.zz",
  "<b>@example.test",
  `${"a".repeat(250)}@example.test`,
])
  check(`${JSON.stringify(bad)?.slice(0, 40)} is not an email`, await add(MENTOR, bad), "email");
check("nothing was saved for those", await list(MENTOR), []);

check("someone with an account is added", await add(MENTOR, "  AMA@Example.test "), "ok");
check("someone without one gets the same answer", await add(MENTOR, "new@example.test"), "ok");
check("adding twice gives the same answer", await add(MENTOR, "ama@example.test"), "ok");
check("the mentor sees both, alike", await list(MENTOR), ["ama@example.test", "new@example.test"]);

// ------------------------------------------------------------- what a student sees
check("the student sees the class", await places(AMA), [CLASS]);
check("nobody is in a class unasked", await status(AMA), undefined);
check("a stranger sees nothing", await places(STRANGER), []);
check("and can't take the place", await take(STRANGER), "ended");
await add(MENTOR, "yaw@example.test");
check("an email nobody proved gets nothing", await places(FAKE), []);
check("and can't take the place", await take(FAKE), "ended");
await db.query("update auth.users set email_confirmed_at = now() where id = $1", [FAKE]);
check("once proved, the place is there", await places(FAKE), [CLASS]);
await db.query("update auth.users set email_confirmed_at = null where id = $1", [FAKE]);
const [{ card }] = await as(AMA, "select * from public.class_places()");
check("the card has the class's name", card.name, "London class");
check("but not how many may join", [card.maxStudents, card.inviteDays], [undefined, undefined]);
await add(MENTOR, "mentor@example.test");
check(
  "a mentor can't join their own class",
  [await places(MENTOR), await take(MENTOR)],
  [[], "ended"],
);

// ------------------------------------------------------------------- saying no
await add(MENTOR, "kofi@example.test");
await no(KOFI);
check("after a no, the class is gone for them", await places(KOFI), []);
check("and can't be taken", await take(KOFI), "ended");
check("the mentor can't tell", (await list(MENTOR)).includes("kofi@example.test"), true);
check("adding again answers ok", await add(MENTOR, "kofi@example.test"), "ok");
await undo(MENTOR, "kofi@example.test");
await add(MENTOR, "kofi@example.test");
check("but the no stands, even after taking it back", await places(KOFI), []);
await no(STRANGER);
check("a no touches only your own place", await places(AMA), [CLASS]);

// ------------------------------------------------------------- taking it back, ending
await undo(MENTOR, "Ama@example.test");
check("a place taken back is gone", [await places(AMA), await take(AMA)], [[], "ended"]);
check("from the mentor's list too", (await list(MENTOR)).includes("ama@example.test"), false);
await add(MENTOR, "ama@example.test");
await age(13.9);
check("still open after almost 14 days", await places(AMA), [CLASS]);
await age(14.1);
check("ended after 14", [await places(AMA), await take(AMA)], [[], "ended"]);
check("and out of the list", await list(MENTOR), []);
await add(MENTOR, "ama@example.test");
check(
  "old emails are deleted, not only hidden",
  (await db.query("select email from private.class_added")).rows,
  [{ email: "ama@example.test" }],
);

// --------------------------------------------------------------------- joining
for (const bad of ["A", "www.scam.com", `A${String.fromCharCode(0x202e)}ma`, null])
  check(`${JSON.stringify(bad)} is not a name`, await take(AMA, bad), "name");
check("the student joins, with no code and no wait", await take(AMA, " Ama S. "), "in");
const { rows: members } = await db.query("select name, status from public.class_members");
check("under the name they chose", members, [{ name: "Ama S.", status: "in" }]);
check("their email is deleted", await list(MENTOR), []);
check("the place can't be used twice", await take(AMA), "ended");
await add(MENTOR, "ama@example.test");
check("someone inside isn't asked again", await places(AMA), []);
check("and adding them says nothing about it", await list(MENTOR), ["ama@example.test"]);
check(
  "the mentor never reads a student's email from the class",
  JSON.stringify(await as(MENTOR, "select * from public.class_members")).includes("@"),
  false,
);

await one(MENTOR, "select public.class_decide($1, $2, false)", [CLASS, AMA]);
check("a removed student can be added again by hand", await places(AMA), [CLASS]);
check("and comes back", [await take(AMA), await status(AMA)], ["in", "in"]);

await saveClass(MENTOR, CLASS, { maxStudents: 1 });
await add(MENTOR, "stranger@example.test");
check("a full class stays full", await take(STRANGER), "full");
check("the place is kept for later", await places(STRANGER), [CLASS]);
await saveClass(MENTOR, CLASS, { maxStudents: 2 });
check("and works once there is room", await take(STRANGER), "in");

// ---------------------------------------------------------------------- limits
await db.exec("delete from private.class_adds; delete from private.class_added");
await db.query(
  "insert into private.class_added (class_id, email) select $1, 'p' || n || '@example.test' from generate_series(1, 100) n",
  [CLASS],
);
check("100 open places is the most for a class", await add(MENTOR, "more@example.test"), "many");
check("one of those can be added again", await add(MENTOR, "p1@example.test"), "ok");
await undo(MENTOR, "p2@example.test");
check("taking one back makes room", await add(MENTOR, "more@example.test"), "ok");
await db.query("insert into private.class_adds (mentor) select $1 from generate_series(1, 98)", [
  MENTOR,
]);
check("100 a day is the most for a mentor", await add(MENTOR, "more@example.test"), "today");
await as(MENTOR, "select public.class_delete($1)", [CLASS]);
await saveClass(MENTOR, CLASS);
check("a new class doesn't start the day again", await add(MENTOR, "a@example.test"), "today");
check("another mentor isn't held back", await add(OTHER, "a@example.test", THEIRS), "ok");
await db.exec("update private.class_adds set added_at = now() - interval '25 hours'");
check("tomorrow it works again", await add(MENTOR, "a@example.test"), "ok");
await as(MENTOR, "select public.class_delete($1)", [CLASS]);
check(
  "deleting a class deletes the emails typed for it",
  (await db.query("select class_id from private.class_added")).rows,
  [{ class_id: THEIRS }],
);

console.log(failed ? `\n${failed} of ${checks} WRONG` : `\nAll good, ${checks} checks`);
process.exit(failed ? 1 : 0);
