-- Corrected charts (docs/CLASS_CORRECTED_CHARTS_PLAN.md). Comes after
-- 20261219200000_class_posts.sql. Checked by supabase/check_class_corrected_charts.mjs.
--
--   private.class_trade_charts   what a student had drawn when they made a class trade
--   private.class_fixes          a mentor's corrected version of one closed trade
--   private.class_fix_people     who it was sent to, who opened it and what they answered
--
-- As before, nobody reads or writes these tables from the app: every call goes through a
-- function that checks who is asking. Nothing here changes or deletes saved rows.

-- ------------------------------------------------------------------ tables --

create table private.class_trade_charts (
  trade uuid constraint class_trade_charts_one primary key
    references private.class_trades (id) on delete cascade,
  chart jsonb not null,
  saved_at timestamptz not null default now()
);

create table private.class_fixes (
  -- Made by the app, so one that is sent twice is still one.
  id uuid primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  -- Gone when its student deletes their account; the lesson stays for the others.
  trade uuid references private.class_trades (id) on delete set null,
  words text not null,
  chart jsonb not null,
  side text not null check (side in ('buy', 'sell')),
  entry double precision not null,
  stop double precision,
  target double precision,
  -- [{"words": "...", "at": moment in ms, "price": number}, ...]
  notes jsonb not null,
  -- The whole class, also those who join later. Otherwise only class_fix_people.
  everyone boolean not null,
  made_at timestamptz not null default now(),
  -- Taken back by the mentor. Kept, because a report may be about it.
  removed_at timestamptz
);
create index class_fixes_class on private.class_fixes (class_id, made_at desc);

create table private.class_fix_people (
  fix uuid not null references private.class_fixes (id) on delete cascade,
  student uuid not null references auth.users (id) on delete cascade,
  seen_at timestamptz,
  answer text check (answer in ('got it', 'question')),
  constraint class_fix_people_one primary key (fix, student)
);

alter table private.class_trade_charts enable row level security;
alter table private.class_fixes enable row level security;
alter table private.class_fix_people enable row level security;
revoke all on private.class_trade_charts, private.class_fixes, private.class_fix_people
  from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers --

-- Words on candles: at most 10, each with its words, a moment that has passed and a price.
create function private.class_notes_ok(n jsonb) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if n is null or jsonb_typeof(n) <> 'array' or jsonb_array_length(n) > 10 then return false; end if;
  if exists (select 1 from jsonb_array_elements(n) x where jsonb_typeof(x) <> 'object') then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_array_elements(n) x
    where exists (select 1 from jsonb_object_keys(x) k where k <> all (array['words', 'at', 'price']))
      or jsonb_typeof(x -> 'words') is distinct from 'string'
      or not private.class_words_ok(x ->> 'words', 1, 500)
      or not private.class_number_ok(
        x -> 'at', 1577836800000, (extract(epoch from now()) * 1000)::numeric, false)
      or not private.class_number_ok(x -> 'price', 0.00000001, 1000000000000, false)
  );
end $$;

-- A stop and a target on the right sides of the entry. Either may be missing.
create function private.class_levels_ok(
  side text, entry double precision, stop double precision, target double precision
) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(side in ('buy', 'sell'), false)
    and private.class_amount_ok(entry)
    and (stop is null or (private.class_amount_ok(stop)
      and case side when 'buy' then stop < entry else stop > entry end))
    and (target is null or (private.class_amount_ok(target)
      and case side when 'buy' then target > entry else target < entry end))
$$;

-- One this person may open: the mentor's own, or sent to them and not taken back.
create function private.class_fix_for_me(wanted uuid) returns private.class_fixes
language sql stable security definer set search_path = '' as $$
  select f.* from private.class_fixes f join public.classes c on c.id = f.class_id
  where f.id = wanted and f.removed_at is null and (
    c.owner = (select auth.uid())
    or (
      private.in_class(c.id)
      and private.mentor_standing(c.owner) is distinct from 'stopped'
      and (f.everyone or exists (
        select 1 from private.class_fix_people p
        where p.fix = f.id and p.student = (select auth.uid())
      ))
    )
  )
$$;

-- ------------------------------------------------------- the student's chart --

-- What the student had drawn. It may change while the trade runs. After it has closed the
-- first one stays, so nobody can draw the right lines after the lesson; a first one that
-- comes late (no internet) is still taken for 7 days.
-- 'ok', 'kept' (there is one already), 'late', 'odd', or 'gone'.
create function public.class_chart_save(account text, trade text, chart jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t private.class_trades;
begin
  select * into t from private.class_trades x
    where x.student = (select auth.uid()) and x.account_key = account and x.trade_id = trade
    for update;
  if not found or not private.in_class(t.class_id) then return 'gone'; end if;
  if not private.class_chart_ok(chart) or chart ->> 'symbol' <> t.symbol
    or (chart ->> 'until')::numeric > extract(epoch from now() + interval '1 day') * 1000
  then return 'odd'; end if;
  if t.closed_at is null then
    insert into private.class_trade_charts (trade, chart) values (t.id, chart)
      on conflict on constraint class_trade_charts_one
      do update set chart = excluded.chart, saved_at = now();
    return 'ok';
  end if;
  if t.closed_at < now() - interval '7 days' then return 'late'; end if;
  insert into private.class_trade_charts (trade, chart) values (t.id, chart)
    on conflict on constraint class_trade_charts_one do nothing;
  return case when found then 'ok' else 'kept' end;
end $$;

-- The student's chart of one trade, for them and for their mentor. Null: there is none.
create function public.class_chart_read(trade uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t private.class_trades;
  me uuid := (select auth.uid());
begin
  select * into t from private.class_trades x where x.id = trade;
  if not found or me is null or not (
    exists (select 1 from public.classes c where c.id = t.class_id and c.owner = me)
    or (t.student = me and private.in_class(t.class_id))
  ) then raise exception 'not allowed'; end if;
  return (select c.chart from private.class_trade_charts c where c.trade = t.id);
end $$;

-- --------------------------------------------------------- the corrected one --

-- Sends a corrected version of a closed trade, to the whole class or to the students named.
-- 'ok', or a word for what to change: 'open' (the trade still runs), 'text', 'levels',
-- 'notes', 'odd' (the chart), 'nobody', 'today', 'full'.
create function public.class_fix_send(
  fix uuid, trade uuid, words text, chart jsonb,
  side text, entry double precision, stop double precision, target double precision,
  notes jsonb, everyone boolean, students uuid[] default '{}'
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t private.class_trades;
  most_a_day constant int := 50;
  most_in_class constant int := 2000;
  chosen uuid[];
begin
  select * into t from private.class_trades x where x.id = trade;
  if not found or fix is null then raise exception 'not allowed'; end if;
  perform private.own_class(t.class_id); -- also holds the class still, so the counts are right
  if exists (select 1 from private.class_fixes f where f.id = fix) then
    if exists (select 1 from private.class_fixes f where f.id = fix and f.class_id = t.class_id)
      then return 'ok'; end if;
    raise exception 'not allowed';
  end if;
  -- About the past only: a better version of a running trade would be telling them to trade.
  if t.closed_at is null then return 'open'; end if;
  if not private.class_words_ok(words, 0, 2000) then return 'text'; end if;
  if not private.class_levels_ok(side, entry, stop, target) then return 'levels'; end if;
  if not private.class_notes_ok(notes) then return 'notes'; end if;
  if not private.class_chart_ok(chart) or chart ->> 'symbol' <> t.symbol
    or (chart ->> 'until')::numeric > extract(epoch from now()) * 1000
  then return 'odd'; end if;
  if everyone is null then raise exception 'not allowed'; end if;
  if not everyone then
    -- Only people who are in this class now. A wrong name in the list is an error, not a guess.
    select array_agg(distinct m.student) into chosen from public.class_members m
      where m.class_id = t.class_id and m.status = 'in' and m.student = any (students);
    if chosen is null then return 'nobody'; end if;
    if cardinality(chosen) <> (select count(distinct s) from unnest(students) s) then
      raise exception 'not allowed';
    end if;
  end if;
  if (
    select count(*) from private.class_fixes f
    where f.class_id = t.class_id and f.made_at > now() - interval '1 day'
  ) >= most_a_day then return 'today'; end if;
  if (select count(*) from private.class_fixes f where f.class_id = t.class_id) >= most_in_class
    then return 'full'; end if;
  insert into private.class_fixes
      (id, class_id, trade, words, chart, side, entry, stop, target, notes, everyone)
    values (fix, t.class_id, t.id, btrim(words), chart, side, entry, stop, target, notes, everyone);
  if not everyone then
    insert into private.class_fix_people (fix, student) select fix, s from unnest(chosen) s;
  end if;
  update private.class_trades x set reviewed_at = coalesce(x.reviewed_at, now()) where x.id = t.id;
  return 'ok';
end $$;

-- Take it back. Students no longer see it.
create function public.class_fix_remove(fix uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  its_class uuid;
begin
  select f.class_id into its_class from private.class_fixes f where f.id = fix;
  if its_class is null then raise exception 'not allowed'; end if;
  perform private.own_class(its_class);
  update private.class_fixes f set removed_at = now() where f.id = fix and f.removed_at is null;
  return found;
end $$;

-- The newest 200 this person may see, without their charts. `trade` only for the mentor and
-- the student who made it: to everyone else it is a trade, not somebody's trade.
create function public.class_fixes_read(class uuid, before timestamptz default 'infinity')
returns table (
  id uuid, trade uuid, symbol text, words text, everyone boolean, made_at timestamptz,
  seen_at timestamptz, answer text, sent_to int, seen_by int, questions int
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_mentor boolean := exists (select 1 from public.classes c where c.id = class and c.owner = me);
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  return query
    select f.id,
      case when is_mentor or t.student = me then f.trade end,
      f.chart ->> 'symbol', f.words, f.everyone, f.made_at, mine.seen_at, mine.answer,
      -- How many it reached is the mentor's to know.
      case when is_mentor then (case when f.everyone
        then (select count(*) from public.class_members m where m.class_id = class and m.status = 'in')
        else (select count(*) from private.class_fix_people p where p.fix = f.id) end)::int end,
      case when is_mentor then (select count(*) from private.class_fix_people p
        where p.fix = f.id and p.seen_at is not null)::int end,
      case when is_mentor then (select count(*) from private.class_fix_people p
        where p.fix = f.id and p.answer = 'question')::int end
    from private.class_fixes f
      left join private.class_trades t on t.id = f.trade
      left join private.class_fix_people mine on mine.fix = f.id and mine.student = me
    where f.class_id = class and f.made_at < coalesce(before, 'infinity')
      and f.removed_at is null
      and (is_mentor or (private.class_fix_for_me(f.id)).id is not null)
    order by f.made_at desc, f.id
    limit 200;
end $$;

-- One of them with everything on it.
create function public.class_fix_read(fix uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  f private.class_fixes := private.class_fix_for_me(fix);
  me uuid := (select auth.uid());
  may_know_trade boolean;
begin
  if f.id is null then raise exception 'not allowed'; end if;
  may_know_trade := exists (select 1 from public.classes c where c.id = f.class_id and c.owner = me)
    or exists (select 1 from private.class_trades t where t.id = f.trade and t.student = me);
  return jsonb_build_object(
    'id', f.id, 'trade', case when may_know_trade then f.trade end,
    'words', f.words, 'chart', f.chart, 'side', f.side, 'entry', f.entry, 'stop', f.stop,
    'target', f.target, 'notes', f.notes, 'made_at', f.made_at
  );
end $$;

-- The student opened it, and may answer. Null only marks it seen; an answer isn't lost again.
create function public.class_fix_seen(fix uuid, my_answer text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  f private.class_fixes := private.class_fix_for_me(fix);
  me uuid := (select auth.uid());
begin
  if my_answer is not null and my_answer not in ('got it', 'question') then
    raise exception 'not allowed';
  end if;
  if f.id is null or not private.in_class(f.class_id) then return false; end if;
  insert into private.class_fix_people (fix, student, seen_at, answer)
    values (f.id, me, now(), my_answer)
    on conflict on constraint class_fix_people_one
    do update set seen_at = coalesce(class_fix_people.seen_at, now()),
      answer = coalesce(excluded.answer, class_fix_people.answer);
  return true;
end $$;

-- For the mentor: who opened it and what they said.
create function public.class_fix_people(fix uuid)
returns table (student uuid, seen_at timestamptz, answer text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.class_fixes f join public.classes c on c.id = f.class_id
    where f.id = fix and c.owner = (select auth.uid())
  ) then raise exception 'not allowed'; end if;
  return query
    select p.student, p.seen_at, p.answer from private.class_fix_people p
    where p.fix = $1 order by p.seen_at desc nulls last, p.student;
end $$;

-- -------------------------------------------------------------- who can call --

revoke all on function
  private.class_notes_ok(jsonb),
  private.class_levels_ok(text, double precision, double precision, double precision),
  private.class_fix_for_me(uuid),
  public.class_chart_save(text, text, jsonb), public.class_chart_read(uuid),
  public.class_fix_send(
    uuid, uuid, text, jsonb, text, double precision, double precision, double precision,
    jsonb, boolean, uuid[]
  ),
  public.class_fix_remove(uuid), public.class_fixes_read(uuid, timestamptz),
  public.class_fix_read(uuid), public.class_fix_seen(uuid, text), public.class_fix_people(uuid)
from public, anon, authenticated;

grant execute on function
  public.class_chart_save(text, text, jsonb), public.class_chart_read(uuid),
  public.class_fix_send(
    uuid, uuid, text, jsonb, text, double precision, double precision, double precision,
    jsonb, boolean, uuid[]
  ),
  public.class_fix_remove(uuid), public.class_fixes_read(uuid, timestamptz),
  public.class_fix_read(uuid), public.class_fix_seen(uuid, text), public.class_fix_people(uuid)
to authenticated;
