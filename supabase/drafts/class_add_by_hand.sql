-- DRAFT, NOT APPLIED. Waits for the founder's yes, then moves to supabase/migrations.
--
-- A mentor adds a student by hand (docs/CLASS_ADD_BY_HAND_PLAN.md). Checked by
-- supabase/check_class_add.mjs.
--
-- The mentor types an email. Whoever signs in with that confirmed email sees the
-- class inside Jaguar and chooses to join or not. Nobody is put in a class unasked,
-- no email is sent, and the mentor is never told whether an email has an account:
-- every answer to the mentor is the same either way.

-- ------------------------------------------------------------------ tables --

-- The emails a mentor typed, for as long as the place is open. Nobody can read it.
create table private.class_added (
  class_id uuid not null references public.classes (id) on delete cascade,
  email text not null,
  added_at timestamptz not null default now(),
  -- The mentor changed their mind.
  taken_back boolean not null default false,
  -- The student said no. Never told to the mentor, because it would prove the account exists.
  declined boolean not null default false,
  primary key (class_id, email)
);
create index class_added_email on private.class_added (email);
create index class_added_when on private.class_added (added_at);

-- One line for each time a mentor adds somebody, to count them. It has no email in
-- it, and outlives the class, so deleting a class doesn't start the count again.
create table private.class_adds (
  mentor uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
create index class_adds_recent on private.class_adds (mentor, added_at);

alter table private.class_added enable row level security;
alter table private.class_adds enable row level security;
revoke all on private.class_added, private.class_adds from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers --

-- How long a place stays open.
create function private.class_add_lasts() returns interval
language sql immutable set search_path = '' as $$ select interval '14 days' $$;

-- My own email, only once I have proved it is mine. Without this, anyone could
-- sign up with someone else's address and take their place.
create function private.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;

-- ----------------------------------------------------------- what mentors do --

-- Open a place for an email: 'ok', 'email' (not an address), 'many' (too many still
-- open in this class) or 'today' (too many in a day). It never looks anyone up.
create function public.class_add(class uuid, student_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  address text := lower(btrim(coalesce(student_email, '')));
  most_open constant int := 100; -- for one class
  most_a_day constant int := 100; -- for one mentor, over all their classes
begin
  perform private.own_class(class);
  if length(address) > 254 or address !~ '^[^@[:space:][:cntrl:]<>"]+@[^@[:space:][:cntrl:]<>"]+\.[^@[:space:][:cntrl:]<>".]+$' then
    return 'email';
  end if;
  -- One at a time for each mentor, so the limit can't be passed by asking twice at once.
  perform pg_advisory_xact_lock(hashtextextended('class_add:' || me::text, 0));
  -- Old emails are other people's details: don't keep them longer than they are useful.
  delete from private.class_added a where a.added_at < now() - private.class_add_lasts();
  delete from private.class_adds a where a.mentor = me and a.added_at < now() - interval '1 day';

  if (select count(*) from private.class_adds a where a.mentor = me) >= most_a_day then
    return 'today';
  end if;
  if (
    select count(*) from private.class_added a
    where a.class_id = class and not a.taken_back and a.email <> address
  ) >= most_open then
    return 'many';
  end if;
  insert into private.class_adds (mentor) values (me);
  insert into private.class_added as a (class_id, email) values (class, address)
    on conflict (class_id, email) do update
      -- A "no" stands until the place ends, so adding again can't pester anyone.
      set taken_back = false, added_at = case when a.declined then a.added_at else now() end;
  return 'ok';
end $$;

-- Who was added and hasn't joined. Someone who said no is still in this list.
create function public.class_added_list(class uuid)
returns table (email text, added_at timestamptz, ends_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.own_class(class);
  return query
    select a.email, a.added_at, a.added_at + private.class_add_lasts()
    from private.class_added a
    where a.class_id = class and not a.taken_back
      and a.added_at > now() - private.class_add_lasts()
    order by a.added_at desc, a.email;
end $$;

-- Close a place before they join.
create function public.class_add_undo(class uuid, student_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.own_class(class);
  update private.class_added a set taken_back = true
    where a.class_id = class and a.email = lower(btrim(student_email));
end $$;

-- ---------------------------------------------------------- what students do --

-- The classes that have a place open for me. The same card as the join page shows.
create function public.class_places() returns table (class_id uuid, card jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, private.class_card(c.settings)
  from private.class_added a join public.classes c on c.id = a.class_id
  where a.email = private.my_email()
    and not a.taken_back and not a.declined
    and a.added_at > now() - private.class_add_lasts()
    and c.owner <> (select auth.uid())
    and not exists (
      select 1 from public.class_members m
      where m.class_id = c.id and m.student = (select auth.uid()) and m.status = 'in'
    )
  order by a.added_at desc
$$;

-- Take the place: 'in', 'ended', 'full' or 'name'. The mentor already chose this
-- person, so there is no code and no waiting, even for someone who was removed.
create function public.class_take_place(class uuid, my_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c public.classes;
begin
  if me is null then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.class_places() p where p.class_id = class) then
    return 'ended';
  end if;
  if not private.class_text_ok(my_name, 2, 40) then return 'name'; end if;
  -- Hold the class still, then look again: the mentor may have just taken it back.
  select * into c from public.classes x where x.id = class for update;
  if not found or not exists (select 1 from public.class_places() p where p.class_id = class) then
    return 'ended';
  end if;
  if (select count(*) from public.class_members m where m.class_id = class and m.status = 'in')
      >= (c.settings ->> 'maxStudents')::int then
    return 'full';
  end if;
  insert into public.class_members as m (class_id, student, name, status, decided_at)
    values (class, me, btrim(my_name), 'in', now())
    on conflict (class_id, student) do update
      set name = excluded.name, status = 'in', asked_at = now(), decided_at = now();
  -- Their email isn't needed any more.
  delete from private.class_added a where a.class_id = class and a.email = private.my_email();
  return 'in';
end $$;

-- No, thank you. The mentor isn't told.
create function public.class_refuse_place(class uuid) returns void
language sql security definer set search_path = '' as $$
  update private.class_added a set declined = true
  where a.class_id = class and a.email = private.my_email()
$$;

-- -------------------------------------------------------------- who can call --

revoke all on function
  private.class_add_lasts(), private.my_email(),
  public.class_add(uuid, text), public.class_added_list(uuid), public.class_add_undo(uuid, text),
  public.class_places(), public.class_take_place(uuid, text), public.class_refuse_place(uuid)
from public, anon, authenticated;

grant execute on function
  public.class_add(uuid, text), public.class_added_list(uuid), public.class_add_undo(uuid, text),
  public.class_places(), public.class_take_place(uuid, text), public.class_refuse_place(uuid)
to authenticated;
