-- DRAFT, NOT APPLIED. Waits for the founder's yes, then moves to supabase/migrations.
--
-- Mentors answer, mentors register, students can report (docs/CLASS_TRUST_PLAN.md).
-- Comes after 20261219140000_class_lessons.sql. Checked by supabase/check_class_trust.mjs.
--
--   private.class_replies   what a mentor wrote on a student's trade
--   private.class_trades    gains: reviewed_at, "your mentor saw this"
--   private.mentors         who registered to teach: starter, verified or stopped
--   private.class_reports   a student's report about a mentor
--   private.staff           who may check mentors and read reports (empty: added by hand)
--
-- Nobody reads or writes these tables from the app. Not a chat: the mentor writes on a
-- trade, and the student answers with one of two words. Free messages need the rules the
-- founder set first (quiet hours, a minimum age).

-- ------------------------------------------------------------------ tables --

create table private.class_replies (
  id uuid primary key default gen_random_uuid(),
  trade uuid not null references private.class_trades (id) on delete cascade,
  words text not null,
  -- The exact spot on the chart, when the mentor picked one.
  spot_at timestamptz,
  spot_price double precision,
  made_at timestamptz not null default now(),
  -- Taken back by the mentor. Kept, because a report may be about it.
  removed_at timestamptz,
  seen_at timestamptz,
  answer text check (answer in ('got it', 'question'))
);
create index class_replies_trade on private.class_replies (trade, made_at);

alter table private.class_trades add column reviewed_at timestamptz;

create table private.mentors (
  person uuid primary key references auth.users (id) on delete cascade,
  standing text not null default 'starter' check (standing in ('starter', 'verified', 'stopped')),
  about jsonb not null,
  -- Put in the bio of the channel they named, to show it is theirs. Not a secret.
  proof text not null,
  registered_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  note text
);

create table private.class_reports (
  id uuid primary key default gen_random_uuid(),
  -- Kept when the class or an account goes: the report still has to be read.
  class_id uuid references public.classes (id) on delete set null,
  class_name text not null,
  mentor uuid references auth.users (id) on delete set null,
  reporter uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('money', 'password', 'rude', 'fake', 'other')),
  words text not null,
  made_at timestamptz not null default now(),
  closed_at timestamptz
);
create index class_reports_open on private.class_reports (made_at) where closed_at is null;

create table private.staff (person uuid primary key references auth.users (id) on delete cascade);

alter table private.class_replies enable row level security;
alter table private.mentors enable row level security;
alter table private.class_reports enable row level security;
alter table private.staff enable row level security;
revoke all on private.class_replies, private.mentors, private.class_reports, private.staff
  from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers --

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.staff s where s.person = (select auth.uid()))
$$;

create function private.mentor_standing(who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.standing from private.mentors m where m.person = who
$$;

-- How many students a starter may have in all their classes together.
create function private.starter_students() returns int
language sql immutable set search_path = '' as $$ select 5 $$;

-- Every function for mentors goes through here first, so someone stopped can do nothing
-- more with a class. Otherwise as before: their own class, held still meanwhile.
create or replace function private.own_class(class uuid) returns public.classes
language plpgsql security definer set search_path = '' as $$
declare
  c public.classes;
begin
  select * into c from public.classes x
    where x.id = class and x.owner = (select auth.uid()) for update;
  if not found or private.mentor_standing(c.owner) = 'stopped' then
    raise exception 'not allowed';
  end if;
  return c;
end $$;

-- A link of someone stopped no longer opens anything. Otherwise as before.
create or replace function private.class_by_link(link text) returns public.classes
language sql stable security definer set search_path = '' as $$
  select c.* from private.class_invites i
  join public.classes c on c.id = i.class_id
  where i.link_hash = private.class_link_hash(link)
    and private.mentor_standing(c.owner) is distinct from 'stopped'
    and (
      c.settings -> 'inviteDays' = 'null'::jsonb
      or i.made_at + make_interval(days => (c.settings ->> 'inviteDays')::int) > now()
    )
$$;

-- ------------------------------------------------------- registering to teach --

-- What is wrong with the answers, or null.
create function private.mentor_problem(a jsonb) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if a is null or jsonb_typeof(a) <> 'object' or length(a::text) > 2000 then return 'answers'; end if;
  if exists (
    select 1 from jsonb_object_keys(a) k
    where k <> all (array['name', 'academy', 'channels', 'trading', 'teaching', 'students', 'style'])
  ) then return 'answers'; end if;
  if jsonb_typeof(a -> 'name') is distinct from 'string'
    or not private.class_text_ok(a ->> 'name', 2, 60) then return 'name'; end if;
  if jsonb_typeof(a -> 'academy') is distinct from 'string'
    or not private.class_text_ok(a ->> 'academy', 0, 60) then return 'academy'; end if;
  if jsonb_typeof(a -> 'style') is distinct from 'string'
    or not private.class_text_ok(a ->> 'style', 2, 80) then return 'style'; end if;
  if coalesce(a ->> 'trading', '') not in ('under 1', '1 to 2', '3 to 5', 'over 5') then return 'trading'; end if;
  if coalesce(a ->> 'teaching', '') not in ('under 1', '1 to 2', '3 to 5', 'over 5') then return 'teaching'; end if;
  if coalesce(a ->> 'students', '') not in ('none', '1 to 10', '11 to 50', 'over 50') then return 'students'; end if;
  -- A name on a known service, never a web address: nothing here can be a trap to click.
  if jsonb_typeof(a -> 'channels') is distinct from 'array' then return 'channels'; end if;
  if jsonb_array_length(a -> 'channels') not between 1 and 4 then return 'channels'; end if;
  if exists (
    select 1 from jsonb_array_elements(a -> 'channels') c
    where jsonb_typeof(c) <> 'object'
      or (select count(*) from jsonb_object_keys(c)) <> 2
      or coalesce(c ->> 'on', '') not in ('telegram', 'x', 'instagram', 'youtube', 'tiktok')
      or coalesce(c ->> 'name', '') !~ '^[A-Za-z0-9_.-]{2,60}$'
  ) then return 'channels'; end if;
  return null;
end $$;

-- Register, or correct the answers while still a starter. 'ok', or a word for what to do.
-- Nobody can set their own standing: it isn't an answer.
create function public.mentor_register(answers jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  wrong text := private.mentor_problem(answers);
  was text;
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_proof text := 'JAGUAR-';
begin
  if me is null then raise exception 'not allowed'; end if;
  if wrong is not null then return wrong; end if;
  if not exists (
    select 1 from auth.users u where u.id = me and u.email_confirmed_at is not null
  ) then return 'email'; end if;
  was := private.mentor_standing(me);
  if was in ('verified', 'stopped') then return was; end if; -- what was checked stays as checked
  for i in 1..6 loop
    new_proof := new_proof || substr(letters, get_byte(extensions.gen_random_bytes(1), 0) % 31 + 1, 1);
  end loop;
  insert into private.mentors as m (person, about, proof) values (me, answers, new_proof)
    on conflict (person) do update set about = excluded.about where m.standing = 'starter';
  return 'ok';
end $$;

-- My own registration; no row when I never registered.
create function public.mentor_me()
returns table (standing text, about jsonb, proof text, most_students int)
language sql stable security definer set search_path = '' as $$
  select m.standing, m.about, m.proof,
    case m.standing when 'starter' then private.starter_students() end
  from private.mentors m where m.person = (select auth.uid())
$$;

-- A first class needs a registration. Changing one needs the class to be yours, as before.
alter function public.class_save(uuid, jsonb) rename to class_save_before_trust;
alter function public.class_save_before_trust(uuid, jsonb) set schema private;
create function public.class_save(class uuid, new_settings jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(private.mentor_standing((select auth.uid())), 'none') not in ('starter', 'verified') then
    raise exception 'register first';
  end if;
  perform private.class_save_before_trust(class, new_settings);
end $$;

-- The one place that counts a starter's students, whatever way someone gets in. Past the
-- limit they wait instead; nobody is lost.
create function private.class_members_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  teacher uuid;
begin
  if new.status <> 'in' or (tg_op = 'UPDATE' and old.status = 'in') then return new; end if;
  select c.owner into teacher from public.classes c where c.id = new.class_id;
  if private.mentor_standing(teacher) = 'verified' then return new; end if;
  -- One at a time for each mentor, so two classes can't both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('starter:' || teacher::text, 0));
  if (
    select count(distinct m.student) from public.class_members m
    join public.classes c on c.id = m.class_id
    where c.owner = teacher and m.status = 'in' and m.student <> new.student
  ) >= private.starter_students() then
    new.status := 'waiting';
    new.decided_at := null;
  end if;
  return new;
end $$;
create trigger class_members_limit before insert or update of status on public.class_members
  for each row execute function private.class_members_limit();

-- As before, and 'starter' when the limit kept a student waiting.
alter function public.class_decide(uuid, uuid, boolean) rename to class_decide_before_trust;
alter function public.class_decide_before_trust(uuid, uuid, boolean) set schema private;
create function public.class_decide(class uuid, who uuid, let_in boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  answer text := private.class_decide_before_trust(class, who, let_in);
begin
  if answer = 'ok' and let_in and not exists (
    select 1 from public.class_members m
    where m.class_id = class and m.student = who and m.status = 'in'
  ) then return 'starter'; end if;
  return answer;
end $$;

-- As before, but says 'waiting' when the limit changed 'in' to that.
alter function public.class_join(text, text, text) rename to class_join_before_trust;
alter function public.class_join_before_trust(text, text, text) set schema private;
create function public.class_join(link text, code text, my_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  answer text := private.class_join_before_trust(link, code, my_name);
  c public.classes;
begin
  if answer <> 'in' then return answer; end if;
  c := private.class_by_link(link);
  return coalesce((
    select m.status from public.class_members m
    where m.class_id = c.id and m.student = (select auth.uid())
  ), answer);
end $$;

-- As before, and who is teaching: 'starter' or 'verified', so nobody joins blind.
create or replace function public.class_look(link text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c public.classes;
begin
  if me is null then raise exception 'not allowed'; end if;
  c := private.class_by_link(link);
  if c.id is null then return null; end if;
  return jsonb_build_object(
    'card', private.class_card(c.settings),
    'photo', private.class_mentor_photo(c),
    'teacher', coalesce(private.mentor_standing(c.owner), 'starter'),
    'mine', c.owner = me,
    'status', (
      select m.status from public.class_members m where m.class_id = c.id and m.student = me
    )
  );
end $$;

drop function public.class_mine();
create function public.class_mine()
returns table (class_id uuid, status text, card jsonb, photo jsonb, teacher text)
language sql stable security definer set search_path = '' as $$
  select c.id, m.status, private.class_card(c.settings), private.class_mentor_photo(c),
    coalesce(private.mentor_standing(c.owner), 'starter')
  from public.class_members m join public.classes c on c.id = m.class_id
  where m.student = (select auth.uid()) and m.status in ('waiting', 'in')
$$;

-- Someone stopped gets no new trades either: the class answers 'gone', and the trade
-- stays in the student's own journal.
alter function public.class_trade_open(
  uuid, text, text, text, text, text, double precision, double precision, double precision,
  double precision, double precision, timestamptz, jsonb, text
) rename to class_trade_open_before_trust;
alter function public.class_trade_open_before_trust(
  uuid, text, text, text, text, text, double precision, double precision, double precision,
  double precision, double precision, timestamptz, jsonb, text
) set schema private;
create function public.class_trade_open(
  task uuid, account text, trade text, market text, way text, setup text,
  entry double precision, stop double precision, target double precision,
  risk double precision, balance double precision, opened timestamptz, replies jsonb,
  kind text default null
) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not allowed'; end if;
  if exists (
    select 1 from private.class_tasks t join public.classes c on c.id = t.class_id
    where t.id = task and private.mentor_standing(c.owner) = 'stopped'
  ) then return 'gone'; end if;
  return private.class_trade_open_before_trust(
    task, account, trade, market, way, setup, entry, stop, target, risk, balance, opened, replies, kind
  );
end $$;

-- ------------------------------------------------------------------ replies --

-- The mentor writes on a trade of their class, with the spot on the chart if they like.
-- 'ok', 'text', 'full', or 'gone' when the student is no longer in the class.
create function public.class_reply_send(
  trade uuid, words text, spot_at timestamptz default null, spot_price double precision default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t private.class_trades;
  most_replies constant int := 20; -- on one trade
begin
  select * into t from private.class_trades x where x.id = trade;
  if not found then raise exception 'not allowed'; end if;
  perform private.own_class(t.class_id);
  if not exists (
    select 1 from public.class_members m
    where m.class_id = t.class_id and m.student = t.student and m.status = 'in'
  ) then return 'gone'; end if;
  if not private.class_words_ok(words, 1, 1000) then return 'text'; end if;
  if (spot_at is null) <> (spot_price is null)
    or (spot_price is not null and not private.class_amount_ok(spot_price))
    or (spot_at is not null and spot_at not between t.opened_at - interval '5 years' and now())
  then return 'odd'; end if;
  if (
    select count(*) from private.class_replies r where r.trade = t.id and r.removed_at is null
  ) >= most_replies then return 'full'; end if;
  insert into private.class_replies (trade, words, spot_at, spot_price)
    values (t.id, btrim(words), spot_at, spot_price);
  update private.class_trades x set reviewed_at = coalesce(x.reviewed_at, now()) where x.id = t.id;
  return 'ok';
end $$;

-- Take a reply back. The student no longer sees it.
create function public.class_reply_remove(reply uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  its_class uuid;
begin
  select t.class_id into its_class from private.class_replies r
    join private.class_trades t on t.id = r.trade where r.id = reply;
  if its_class is null then raise exception 'not allowed'; end if;
  perform private.own_class(its_class);
  update private.class_replies r set removed_at = now() where r.id = reply and r.removed_at is null;
  return found;
end $$;

-- The mentor reads all of a class's; a student only those on their own trades. A removed
-- one comes as removed and without its words, so an open page can drop it.
create function public.class_replies_read(class uuid, since timestamptz default '-infinity')
returns table (
  id uuid, trade uuid, words text, spot_at timestamptz, spot_price double precision,
  made_at timestamptz, removed boolean, seen_at timestamptz, answer text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_mentor boolean := exists (select 1 from public.classes c where c.id = class and c.owner = me);
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  return query
    select r.id, r.trade, case when r.removed_at is null then r.words else '' end,
      r.spot_at, r.spot_price, r.made_at, r.removed_at is not null, r.seen_at, r.answer
    from private.class_replies r join private.class_trades t on t.id = r.trade
    where t.class_id = class and (is_mentor or t.student = me)
      and greatest(r.made_at, r.removed_at, r.seen_at) > coalesce(since, '-infinity')
    order by r.made_at, r.id
    limit 1000;
end $$;

-- The student saw it, and may answer 'got it' or 'question'. Null only marks it seen.
create function public.class_reply_seen(reply uuid, my_answer text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if my_answer is not null and my_answer not in ('got it', 'question') then
    raise exception 'not allowed';
  end if;
  update private.class_replies r
    set seen_at = now(), answer = coalesce(my_answer, r.answer)
    from private.class_trades t
    where r.id = reply and t.id = r.trade and t.student = (select auth.uid())
      and r.removed_at is null and private.in_class(t.class_id);
  return found;
end $$;

-- "Your mentor saw this", for many trades at once. Says how many were new.
create function public.class_trades_review(class uuid, trades uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  done int;
begin
  perform private.own_class(class);
  if trades is null or cardinality(trades) > 500 then raise exception 'not allowed'; end if;
  update private.class_trades t set reviewed_at = now()
    where t.class_id = class and t.id = any (trades) and t.reviewed_at is null;
  get diagnostics done = row_count;
  return done;
end $$;

create function public.class_reviews_read(class uuid, since timestamptz default '-infinity')
returns table (trade uuid, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_mentor boolean := exists (select 1 from public.classes c where c.id = class and c.owner = me);
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  return query
    select t.id, t.reviewed_at from private.class_trades t
    where t.class_id = class and (is_mentor or t.student = me)
      and t.reviewed_at > coalesce(since, '-infinity')
    order by t.reviewed_at, t.id
    limit 5000;
end $$;

-- ------------------------------------------------------------------ reports --

-- A student, also one who left or was refused, reports the mentor of a class. The mentor
-- is never told, not even that there is one. 'ok', 'text' or 'today' (too many in a day).
create function public.class_report(class uuid, reason text, words text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c public.classes;
  most_a_day constant int := 5;
begin
  if me is null then raise exception 'not allowed'; end if;
  select * into c from public.classes x where x.id = class;
  if not found or not exists (
    select 1 from public.class_members m where m.class_id = class and m.student = me
  ) then raise exception 'not allowed'; end if;
  if coalesce(reason, '') not in ('money', 'password', 'rude', 'fake', 'other') then return 'text'; end if;
  -- Web addresses are allowed here: they can be the proof. Hidden characters are not.
  if words is null or length(words) > 2000
    or words ~ E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F-\\x9F\\u061C\\u200B\\u200E\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]'
  then return 'text'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:' || me::text, 0));
  if (
    select count(*) from private.class_reports r
    where r.reporter = me and r.made_at > now() - interval '1 day'
  ) >= most_a_day then return 'today'; end if;
  insert into private.class_reports (class_id, class_name, mentor, reporter, reason, words)
    values (c.id, coalesce(c.settings ->> 'name', ''), c.owner, me, reason, btrim(words));
  return 'ok';
end $$;

-- -------------------------------------------------------------------- staff --

-- Who registered, the ones still to check first.
create function public.staff_mentors()
returns table (
  person uuid, standing text, about jsonb, proof text, registered_at timestamptz,
  decided_at timestamptz, note text, students bigint, open_reports bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'not allowed'; end if;
  return query
    select m.person, m.standing, m.about, m.proof, m.registered_at, m.decided_at, m.note,
      (select count(distinct x.student) from public.class_members x
        join public.classes c on c.id = x.class_id where c.owner = m.person and x.status = 'in'),
      (select count(*) from private.class_reports r where r.mentor = m.person and r.closed_at is null)
    from private.mentors m
    order by (m.standing = 'starter') desc, m.registered_at desc
    limit 500;
end $$;

-- Verify, stop, or put back. Never for yourself.
create function public.staff_decide(who uuid, new_standing text, why text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() or who = (select auth.uid()) then raise exception 'not allowed'; end if;
  if coalesce(new_standing, '') not in ('starter', 'verified', 'stopped')
    or not private.class_words_ok(why, 1, 500) then raise exception 'check this setting'; end if;
  update private.mentors m
    set standing = new_standing, note = why, decided_at = now(), decided_by = (select auth.uid())
    where m.person = who;
  return found;
end $$;

-- Reports, without who sent them: that is looked up only when the law asks.
create function public.staff_reports()
returns table (
  id uuid, class_name text, mentor uuid, reason text, words text, made_at timestamptz, closed boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'not allowed'; end if;
  return query
    select r.id, r.class_name, r.mentor, r.reason, r.words, r.made_at, r.closed_at is not null
    from private.class_reports r order by (r.closed_at is null) desc, r.made_at desc limit 500;
end $$;

create function public.staff_report_close(report uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'not allowed'; end if;
  update private.class_reports r set closed_at = now() where r.id = report and r.closed_at is null;
  return found;
end $$;

-- -------------------------------------------------------------- who can call --

-- Postgres lets everyone call a new function, so take that away first; and the old inner
-- ones must not be a way around the new.
revoke all on function
  private.is_staff(), private.mentor_standing(uuid), private.starter_students(),
  private.mentor_problem(jsonb), private.class_members_limit(),
  private.class_save_before_trust(uuid, jsonb),
  private.class_decide_before_trust(uuid, uuid, boolean),
  private.class_join_before_trust(text, text, text),
  private.class_trade_open_before_trust(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb, text
  ),
  public.mentor_register(jsonb), public.mentor_me(), public.class_save(uuid, jsonb),
  public.class_decide(uuid, uuid, boolean), public.class_join(text, text, text),
  public.class_mine(),
  public.class_trade_open(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb, text
  ),
  public.class_reply_send(uuid, text, timestamptz, double precision),
  public.class_reply_remove(uuid), public.class_replies_read(uuid, timestamptz),
  public.class_reply_seen(uuid, text), public.class_trades_review(uuid, uuid[]),
  public.class_reviews_read(uuid, timestamptz), public.class_report(uuid, text, text),
  public.staff_mentors(), public.staff_decide(uuid, text, text), public.staff_reports(),
  public.staff_report_close(uuid)
from public, anon, authenticated;

grant execute on function
  public.mentor_register(jsonb), public.mentor_me(), public.class_save(uuid, jsonb),
  public.class_decide(uuid, uuid, boolean), public.class_join(text, text, text),
  public.class_mine(),
  public.class_trade_open(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb, text
  ),
  public.class_reply_send(uuid, text, timestamptz, double precision),
  public.class_reply_remove(uuid), public.class_replies_read(uuid, timestamptz),
  public.class_reply_seen(uuid, text), public.class_trades_review(uuid, uuid[]),
  public.class_reviews_read(uuid, timestamptz), public.class_report(uuid, text, text),
  public.staff_mentors(), public.staff_decide(uuid, text, text), public.staff_reports(),
  public.staff_report_close(uuid)
to authenticated;
