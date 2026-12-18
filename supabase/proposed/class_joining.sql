-- PROPOSED, NOT APPLIED. Joining a class (docs/CLASS_JOINING_PLAN.md).
-- It moves to supabase/migrations/ only after the founder says yes.
--
-- Two tables people can read a little of, and two nobody can read at all:
--
--   public.classes         a class and its settings     its mentor reads it
--   public.class_members   who asked, who is in         the mentor, and each student their own row
--   private.class_invites  hashes of the link and code  nobody
--   private.class_tries    wrong codes, to count them   nobody
--
-- Nobody can write to any of them from the app. Every change goes through a
-- function below that checks who is asking first. A student's own accounts,
-- journal and notes are in other tables that nothing here touches.

create schema if not exists private;
create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------------ tables --

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  settings jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index classes_owner on public.classes (owner);

create table public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  student uuid not null references auth.users (id) on delete cascade,
  -- The name they chose for this class. Their email is never shown to the mentor.
  name text not null,
  status text not null check (status in ('waiting', 'in', 'refused', 'left')),
  asked_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (class_id, student)
);
create index class_members_student on public.class_members (student);

create table private.class_invites (
  class_id uuid primary key references public.classes (id) on delete cascade,
  link_hash bytea not null unique,
  code_hash bytea not null,
  made_at timestamptz not null default now()
);

create table private.class_tries (
  class_id uuid not null references public.classes (id) on delete cascade,
  student uuid not null references auth.users (id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index class_tries_recent on private.class_tries (class_id, student, tried_at);

-- -------------------------------------------------------------- who can read --

alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table private.class_invites enable row level security;
alter table private.class_tries enable row level security;

revoke all on public.classes, public.class_members from public, anon, authenticated;
revoke all on private.class_invites, private.class_tries from public, anon, authenticated;
grant select on public.classes, public.class_members to authenticated;

create policy "Mentors read their own classes" on public.classes
  for select to authenticated using ((select auth.uid()) = owner);

create policy "Students read their own place" on public.class_members
  for select to authenticated using ((select auth.uid()) = student);

-- Looks at classes, whose own policy only lets its mentor through.
create policy "Mentors read who is in their classes" on public.class_members
  for select to authenticated using (
    exists (
      select 1 from public.classes c
      where c.id = class_id and c.owner = (select auth.uid())
    )
  );

-- ------------------------------------------------------------ the secret key --

-- The code is short, so its hash also needs a key. Supabase Vault keeps it
-- encrypted, with the encryption key outside the database.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'class_code_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'), 'class_code_key', 'Hashes class codes'
    );
  end if;
end $$;

create function private.class_code_hash(class uuid, code text) returns bytea
language plpgsql stable security definer set search_path = '' as $$
declare
  key text;
begin
  select s.decrypted_secret into key
    from vault.decrypted_secrets s where s.name = 'class_code_key';
  -- Without the key every hash would be empty, so stop rather than compare nothing.
  if key is null then raise exception 'class key missing'; end if;
  return extensions.hmac(
    class::text || ':' || upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')),
    key, 'sha256'
  );
end $$;

create function private.class_link_hash(link text) returns bytea
language sql immutable set search_path = '' as $$
  select extensions.digest(coalesce(link, ''), 'sha256')
$$;

-- -------------------------------------------------------------- checking text --

-- The same checks as class-text.ts: no hidden characters, no web addresses.
create function private.class_text_ok(t text, shortest int, longest int) returns boolean
language sql immutable set search_path = '' as $$
  select t is not null
    and length(btrim(t)) between shortest and longest
    and t !~ E'[\\x01-\\x1F\\x7F-\\x9F\\u061C\\u200B\\u200E\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]'
    and t !~* E'://|\\mwww\\.|\\m[[:alnum:]_-]+\\.(com|net|org|io|me|gg|ly|app|co|xyz|info|link|site|online)\\M'
$$;

-- Says what is wrong with a class's settings, or null when they are fine.
create function private.class_problem(s jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare
  known constant text[] := array[
    'name', 'mentorName', 'about', 'language', 'markets', 'strategies', 'questions', 'levels',
    'startingBalance', 'lessons', 'approveStudents', 'maxStudents', 'inviteDays', 'maxRiskPct',
    'needStop', 'minReward', 'hours', 'side', 'countBroken', 'strict', 'maxTradesPerDay', 'maxDailyLossPct',
    'timeZone'
  ];
begin
  if s is null or jsonb_typeof(s) <> 'object' or length(s::text) > 20000 then return 'settings'; end if;
  if exists (select 1 from jsonb_object_keys(s) k where k <> all (known)) then return 'unknown'; end if;
  if jsonb_typeof(s -> 'name') is distinct from 'string'
    or not private.class_text_ok(s ->> 'name', 2, 40) then return 'name'; end if;
  if jsonb_typeof(s -> 'mentorName') is distinct from 'string'
    or not private.class_text_ok(s ->> 'mentorName', 2, 40) then return 'mentorName'; end if;
  -- Every other piece of text, however deep: levels, questions, the description.
  if exists (
    select 1 from jsonb_path_query(s, 'strict $.** ? (@.type() == "string")') v
    where not private.class_text_ok(v #>> '{}', 0, 240)
  ) then return 'text'; end if;
  if jsonb_typeof(s -> 'approveStudents') is distinct from 'boolean' then
    return 'approveStudents';
  end if;
  if jsonb_typeof(s -> 'startingBalance') is distinct from 'number' then return 'startingBalance'; end if;
  if (s ->> 'startingBalance')::numeric not between 100 and 10000000 then return 'startingBalance'; end if;
  if jsonb_typeof(s -> 'maxStudents') is distinct from 'number' then return 'maxStudents'; end if;
  if (s ->> 'maxStudents')::numeric not between 1 and 500
    or (s ->> 'maxStudents')::numeric % 1 <> 0 then return 'maxStudents'; end if;
  if s -> 'inviteDays' is null
    or s -> 'inviteDays' not in ('7'::jsonb, '30'::jsonb, '90'::jsonb, 'null'::jsonb) then
    return 'inviteDays';
  end if;
  return null;
end $$;

-- ----------------------------------------------------------- what mentors do --

-- Stops anyone but the class's mentor, and holds the class still meanwhile,
-- so two people can't both take the last place.
create function private.own_class(class uuid) returns public.classes
language plpgsql security definer set search_path = '' as $$
declare
  c public.classes;
begin
  select * into c from public.classes x
    where x.id = class and x.owner = (select auth.uid()) for update;
  if not found then raise exception 'not allowed'; end if;
  return c;
end $$;

-- Make a class, or change its settings.
create function public.class_save(class uuid, new_settings jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  wrong text := private.class_problem(new_settings);
  max_classes constant int := 50;
begin
  if me is null or class is null then raise exception 'not allowed'; end if;
  if wrong is not null then raise exception 'check this setting: %', wrong; end if;
  if exists (select 1 from public.classes c where c.id = class) then
    perform private.own_class(class);
    update public.classes set settings = new_settings, updated_at = now() where id = class;
    return;
  end if;
  -- One at a time for each mentor, so the limit can't be passed by asking twice at once.
  perform pg_advisory_xact_lock(hashtextextended('class_save:' || me::text, 0));
  if (select count(*) from public.classes c where c.owner = me) >= max_classes then
    raise exception 'too many classes';
  end if;
  insert into public.classes (id, owner, settings) values (class, me, new_settings);
end $$;

-- A new link and code. They are given back this once: only hashes are kept.
-- The old ones stop working; students already inside stay.
create function public.class_new_invite(class uuid) returns table (link text, code text)
language plpgsql security definer set search_path = '' as $$
declare
  -- No 0, O, 1, I or L: easy to read out loud (the same letters as makeCode).
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_link text := encode(extensions.gen_random_bytes(16), 'hex');
  new_code text := '';
  b int;
begin
  perform private.own_class(class);
  while length(new_code) < 8 loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    -- 248 is 8 x 31: bytes above it would make some letters likelier than others.
    if b < 248 then new_code := new_code || substr(letters, b % 31 + 1, 1); end if;
  end loop;
  insert into private.class_invites as i (class_id, link_hash, code_hash)
    values (class, private.class_link_hash(new_link), private.class_code_hash(class, new_code))
    on conflict (class_id) do update
      set link_hash = excluded.link_hash, code_hash = excluded.code_hash, made_at = now();
  return query select new_link, substr(new_code, 1, 4) || '-' || substr(new_code, 5);
end $$;

-- Let a student in, or refuse them. Refusing someone already in removes them.
create function public.class_decide(class uuid, who uuid, let_in boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.classes := private.own_class(class);
begin
  if let_in is null then raise exception 'not allowed'; end if;
  if let_in and (
    select count(*) from public.class_members m
    where m.class_id = class and m.status = 'in' and m.student <> who
  ) >= (c.settings ->> 'maxStudents')::int then
    return 'full';
  end if;
  update public.class_members m
    set status = case when let_in then 'in' else 'refused' end, decided_at = now()
    -- Someone who left chose to: only they can come back.
    where m.class_id = class and m.student = who and m.status <> 'left';
  return case when found then 'ok' else 'gone' end;
end $$;

create function public.class_delete(class uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.own_class(class);
  delete from public.classes c where c.id = class;
end $$;

-- How many wrong codes were typed in the last day, so a mentor can see a leak.
create function public.class_wrong_codes(class uuid) returns int
language plpgsql security definer set search_path = '' as $$
begin
  perform private.own_class(class);
  return (
    select count(*) from private.class_tries t
    where t.class_id = class and t.tried_at > now() - interval '1 day'
  );
end $$;

-- ---------------------------------------------------------- what students do --

-- What a student sees of a class: only the parts chosen here.
create function private.class_card(s jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(s) e
  where e.key in (
    'name', 'mentorName', 'about', 'language', 'markets', 'strategies', 'questions', 'levels',
    'startingBalance', 'lessons', 'approveStudents', 'maxRiskPct', 'needStop', 'minReward',
    'hours', 'side', 'countBroken', 'strict', 'maxTradesPerDay', 'maxDailyLossPct', 'timeZone'
  )
$$;

-- The class behind a link that still works; nothing for any other link.
create function private.class_by_link(link text) returns public.classes
language sql stable security definer set search_path = '' as $$
  select c.* from private.class_invites i
  join public.classes c on c.id = i.class_id
  where i.link_hash = private.class_link_hash(link)
    and (
      c.settings -> 'inviteDays' = 'null'::jsonb
      or i.made_at + make_interval(days => (c.settings ->> 'inviteDays')::int) > now()
    )
$$;

-- The page a student sees before they join. No names or numbers of other students.
create function public.class_look(link text) returns jsonb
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
    'mine', c.owner = me,
    'status', (
      select m.status from public.class_members m where m.class_id = c.id and m.student = me
    )
  );
end $$;

-- Ask to join. Answers in one word and never raises for a wrong code: an error
-- would undo the row that counts the try.
create function public.class_join(link text, code text, my_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c public.classes;
  was text;
  next_status text;
  most_tries constant int := 5; -- wrong codes in an hour, for one account
  most_waiting constant int := 500;
begin
  if me is null then raise exception 'not allowed'; end if;
  c := private.class_by_link(link);
  if c.id is null then return 'ended'; end if;
  if c.owner = me then return 'own'; end if;
  if not private.class_text_ok(my_name, 2, 40) then return 'name'; end if;

  -- One person at a time, with the settings as they are now: the mentor may have
  -- just changed the limit or deleted the class.
  select * into c from public.classes x where x.id = c.id for update;
  if not found then return 'ended'; end if;
  select m.status into was from public.class_members m where m.class_id = c.id and m.student = me;
  if was in ('waiting', 'in', 'refused') then return was; end if;

  if (
    select count(*) from private.class_tries t
    where t.class_id = c.id and t.student = me and t.tried_at > now() - interval '1 hour'
  ) >= most_tries then
    return 'locked';
  end if;
  if not exists (
    select 1 from private.class_invites i
    where i.class_id = c.id and i.code_hash = private.class_code_hash(c.id, code)
  ) then
    delete from private.class_tries t
      where t.class_id = c.id and t.tried_at < now() - interval '1 day';
    insert into private.class_tries (class_id, student) values (c.id, me);
    return 'wrong';
  end if;

  if (select count(*) from public.class_members m where m.class_id = c.id and m.status = 'in')
      >= (c.settings ->> 'maxStudents')::int
    or (select count(*) from public.class_members m where m.class_id = c.id and m.status = 'waiting')
      >= most_waiting then
    return 'full';
  end if;

  -- Only a clear "false" lets students in unseen.
  next_status := case when c.settings -> 'approveStudents' = 'false'::jsonb then 'in' else 'waiting' end;
  insert into public.class_members as m (class_id, student, name, status, decided_at)
    values (c.id, me, btrim(my_name), next_status, case when next_status = 'in' then now() end)
    on conflict (class_id, student) do update
      set name = excluded.name, status = excluded.status, asked_at = now(),
        decided_at = excluded.decided_at;
  return next_status;
end $$;

create function public.class_leave(class uuid) returns void
language sql security definer set search_path = '' as $$
  update public.class_members m set status = 'left', decided_at = now()
  where m.class_id = class and m.student = (select auth.uid()) and m.status in ('waiting', 'in')
$$;

-- The classes I am in or waiting for. Waiting students see only what the join page showed.
create function public.class_mine() returns table (class_id uuid, status text, card jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, m.status, private.class_card(c.settings)
  from public.class_members m join public.classes c on c.id = m.class_id
  where m.student = (select auth.uid()) and m.status in ('waiting', 'in')
$$;

-- -------------------------------------------------------------- who can call --

-- Postgres lets everyone call a new function, so take that away first.
revoke all on function
  private.class_code_hash(uuid, text), private.class_link_hash(text),
  private.class_text_ok(text, int, int), private.class_problem(jsonb), private.own_class(uuid),
  private.class_card(jsonb), private.class_by_link(text),
  public.class_save(uuid, jsonb), public.class_new_invite(uuid),
  public.class_decide(uuid, uuid, boolean), public.class_delete(uuid),
  public.class_wrong_codes(uuid), public.class_look(text), public.class_join(text, text, text),
  public.class_leave(uuid), public.class_mine()
from public, anon, authenticated;

-- Signed-in people only. Each function then checks whose class it is.
grant execute on function
  public.class_save(uuid, jsonb), public.class_new_invite(uuid),
  public.class_decide(uuid, uuid, boolean), public.class_delete(uuid),
  public.class_wrong_codes(uuid), public.class_look(text), public.class_join(text, text, text),
  public.class_leave(uuid), public.class_mine()
to authenticated;
