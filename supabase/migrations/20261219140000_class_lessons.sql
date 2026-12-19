-- Order types, and lessons students practise by marking a chart
-- (docs/CLASS_LESSONS_PLAN.md). Comes after 20261219090000_class_trades.sql.
-- Checked by supabase/check_class_lessons.mjs.
--
--   private.class_trades    gains: order_type (market, limit or stop)
--   private.class_lessons   what the mentor explains, an example chart, a chart to mark
--   private.class_marks     what each student marked on that chart
--
-- As before, nobody reads or writes the tables from the app: everything goes through a
-- function that checks who is asking. Nothing here changes or deletes saved rows.
--
-- A chart is kept as "this market, this timeframe, up to this moment" with the lines
-- and indicators on it, never as prices: each browser fetches the candles itself.

-- -------------------------------------------------------------- order types --

-- Null for trades made before this, and for an app that doesn't say. Like the stop, it
-- is the student's word: Jaguar's own record doesn't have it.
alter table private.class_trades
  add column order_type text check (order_type in ('market', 'limit', 'stop'));

-- A list of allowed order types, or null: any. Missing is fine too, as before.
create function private.class_order_types_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case coalesce(jsonb_typeof(v), 'null')
    when 'null' then true
    when 'array' then jsonb_array_length(v) between 1 and 3
      and not exists (
        select 1 from jsonb_array_elements(v) t
        where t not in ('"market"'::jsonb, '"limit"'::jsonb, '"stop"'::jsonb)
      )
    else false end
$$;

-- The checks of a class's settings as they were, kept whole under another name; the new
-- setting is checked first and the rest is handed on. So no old rule is copied by hand.
alter function private.class_problem(jsonb) rename to class_problem_before_orders;
create function private.class_problem(s jsonb) returns text
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(s) = 'object' and not private.class_order_types_ok(s -> 'orderTypes')
      then 'orderTypes'
    when jsonb_typeof(s) = 'object' then private.class_problem_before_orders(s - 'orderTypes')
    else private.class_problem_before_orders(s) end
$$;

-- The same for an assignment, which also gains `practice`: "trade" (or missing) to make
-- trades, "mark" to mark a chart. 'order' joins the rules a mentor can make a must.
alter function private.class_task_problem(jsonb) rename to class_task_problem_before_orders;
create function private.class_task_problem(s jsonb) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if s is null or jsonb_typeof(s) <> 'object' or length(s::text) > 8000 then return 'settings'; end if;
  if not private.class_order_types_ok(s -> 'orderTypes') then return 'orderTypes'; end if;
  if coalesce(s -> 'practice', '"trade"'::jsonb) not in ('"trade"'::jsonb, '"mark"'::jsonb) then
    return 'practice';
  end if;
  -- A must about order types means nothing without saying which.
  if jsonb_typeof(s -> 'strict') = 'array' and s -> 'strict' ? 'order' then
    if coalesce(jsonb_typeof(s -> 'orderTypes'), 'null') <> 'array' then return 'strict'; end if;
    s := jsonb_set(s, '{strict}', (s -> 'strict') - 'order');
  end if;
  return private.class_task_problem_before_orders(s - 'orderTypes' - 'practice');
end $$;

-- What a student sees before joining, with the new rule.
create or replace function private.class_card(s jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(s) e
  where e.key in (
    'name', 'mentorName', 'about', 'language', 'markets', 'strategies', 'questions', 'levels',
    'startingBalance', 'lessons', 'approveStudents', 'maxRiskPct', 'needStop', 'minReward',
    'hours', 'side', 'countBroken', 'strict', 'maxTradesPerDay', 'maxDailyLossPct', 'timeZone',
    'orderTypes'
  )
$$;

-- Report a trade, as before, and say how it opened. The old function does all the old
-- checks; this one adds the order type to a row that has none yet. `kind` can be left
-- out, so an app that hasn't been updated still works.
alter function public.class_trade_open(
  uuid, text, text, text, text, text, double precision, double precision, double precision,
  double precision, double precision, timestamptz, jsonb
) rename to class_trade_open_before_orders;
alter function public.class_trade_open_before_orders(
  uuid, text, text, text, text, text, double precision, double precision, double precision,
  double precision, double precision, timestamptz, jsonb
) set schema private;
revoke all on function private.class_trade_open_before_orders(
  uuid, text, text, text, text, text, double precision, double precision, double precision,
  double precision, double precision, timestamptz, jsonb
) from public, anon, authenticated;

create function public.class_trade_open(
  task uuid, account text, trade text, market text, way text, setup text,
  entry double precision, stop double precision, target double precision,
  risk double precision, balance double precision, opened timestamptz, replies jsonb,
  kind text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  already boolean;
  answer text;
begin
  if me is null then raise exception 'not allowed'; end if;
  if kind is not null and kind not in ('market', 'limit', 'stop') then return 'odd'; end if;
  -- An assignment to mark a chart takes no trades.
  if exists (
    select 1 from private.class_tasks t where t.id = task and t.settings ->> 'practice' = 'mark'
  ) then return 'gone'; end if;
  already := exists (
    select 1 from private.class_trades x
    where x.student = me and x.account_key = account and x.trade_id = trade
  );
  answer := private.class_trade_open_before_orders(
    task, account, trade, market, way, setup, entry, stop, target, risk, balance, opened, replies
  );
  -- Only on the first report: what was sent never changes, and neither does this.
  if answer = 'ok' and not already and kind is not null then
    update private.class_trades x set order_type = kind
      where x.student = me and x.account_key = account and x.trade_id = trade;
  end if;
  return answer;
end $$;

-- The trades as before, with the order type last. A new column needs the function made
-- again. Still no balance, no dollars and no account name.
drop function public.class_trades_read(uuid, timestamptz, uuid);
create function public.class_trades_read(
  class uuid, since timestamptz default '-infinity', after_id uuid default null
) returns table (
  id uuid, student uuid, task_id uuid, symbol text, side text, strategy text,
  entry double precision, stop double precision, target double precision,
  risk_pct double precision, reward double precision, result_pct double precision,
  exit double precision, opened_at timestamptz, closed_at timestamptz, replies jsonb,
  standing text, changed_at timestamptz, order_type text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_mentor boolean := exists (
    select 1 from public.classes c where c.id = class and c.owner = me
  );
  page constant int := 500;
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  return query
    select t.id, t.student, t.task_id, t.symbol, t.side, t.strategy, t.entry, t.stop, t.target,
      t.risk_pct, abs(t.target - t.entry) / abs(t.entry - t.stop),
      t.pnl / t.balance * 100, t.exit, t.opened_at, t.closed_at, t.replies,
      private.class_trade_standing(t), t.changed_at, t.order_type
    from private.class_trades t
    where t.class_id = class and (is_mentor or t.student = me)
      and (
        t.changed_at > coalesce(since, '-infinity')
        or (t.changed_at = since and (after_id is null or t.id > after_id))
      )
    order by t.changed_at, t.id
    limit page;
end $$;

-- ------------------------------------------------------------------ lessons --

create table private.class_lessons (
  task_id uuid primary key references private.class_tasks (id) on delete cascade,
  words text not null,
  -- A chart the mentor marked, shown with the explanation. Null: words only.
  example jsonb,
  -- For "mark" assignments: the chart to mark (with no marks on it), and the mentor's own
  -- marks on it, which a student sees only after sending theirs.
  practice jsonb,
  answer jsonb,
  changed_at timestamptz not null default now()
);

create table private.class_marks (
  task_id uuid not null references private.class_tasks (id) on delete cascade,
  student uuid not null references auth.users (id) on delete cascade,
  chart jsonb not null,
  note text not null,
  sent_at timestamptz not null default now(),
  primary key (task_id, student)
);

alter table private.class_lessons enable row level security;
alter table private.class_marks enable row level security;
revoke all on private.class_lessons, private.class_marks from public, anon, authenticated;

-- Words that may have line breaks. Otherwise the same limits as every other text: no
-- hidden characters and no web addresses.
create function private.class_words_ok(t text, shortest int, longest int) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    length(t) <= longest
      and private.class_text_ok(translate(t, E'\r\n\t', '   '), shortest, longest),
    false
  )
$$;

-- A chart as the app sends it: market, timeframe, the last moment shown, and what is
-- drawn on it. Drawings and indicators are opaque here, so only their size, number and
-- text are limited; the app reads them back as untrusted data.
create function private.class_chart_ok(c jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  first_ms constant numeric := 1577836800000; -- 2020
  last_ms constant numeric := 4102444800000; -- 2100
begin
  if c is null or jsonb_typeof(c) <> 'object' or length(c::text) > 60000 then return false; end if;
  if exists (
    select 1 from jsonb_object_keys(c) k
    where k <> all (array['symbol', 'interval', 'until', 'drawings', 'indicators'])
  ) then return false; end if;
  if jsonb_typeof(c -> 'symbol') is distinct from 'string'
    or c ->> 'symbol' !~ '^[A-Za-z0-9_]{2,20}$' then return false; end if;
  if jsonb_typeof(c -> 'interval') is distinct from 'string'
    or c ->> 'interval' !~ '^[0-9]{1,3}[smhdwM]$' then return false; end if;
  if not private.class_number_ok(c -> 'until', first_ms, last_ms, false) then return false; end if;
  if jsonb_typeof(c -> 'drawings') is distinct from 'array'
    or jsonb_typeof(c -> 'indicators') is distinct from 'array' then return false; end if;
  if jsonb_array_length(c -> 'drawings') > 100 or jsonb_array_length(c -> 'indicators') > 20 then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements((c -> 'drawings') || (c -> 'indicators')) x
    where jsonb_typeof(x) <> 'object'
  ) then return false; end if;
  -- Every piece of text inside, however deep, and the names of the fields too.
  return not exists (
    select 1 from jsonb_path_query(c, 'strict $.** ? (@.type() == "string")') v
    where not private.class_text_ok(v #>> '{}', 0, 200)
  ) and not exists (
    select 1 from jsonb_path_query(c, 'strict $.** ? (@.type() == "object")') o,
      jsonb_object_keys(o) k
    where k !~ '^[A-Za-z0-9_.-]{1,40}$'
  );
end $$;

-- Two charts of the same market, timeframe and moment.
create function private.class_same_chart(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select a -> 'symbol' = b -> 'symbol' and a -> 'interval' = b -> 'interval'
    and a -> 'until' = b -> 'until'
$$;

-- Give an assignment its lesson, or correct it. Once a student has sent marks the
-- charts stay as they are, because those marks were made on them; words can be fixed.
create function public.class_lesson_save(
  task uuid, words text, example jsonb, practice jsonb, answer jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t private.class_tasks;
  was private.class_lessons;
  is_mark boolean;
begin
  select * into t from private.class_tasks x where x.id = task;
  if not found then raise exception 'not allowed'; end if;
  perform private.own_class(t.class_id); -- also holds the class still meanwhile
  is_mark := coalesce(t.settings ->> 'practice', 'trade') = 'mark';

  if not private.class_words_ok(words, 1, 3000) then raise exception 'check this setting: words'; end if;
  if example is not null and not private.class_chart_ok(example) then
    raise exception 'check this setting: example';
  end if;
  if is_mark <> (practice is not null) then raise exception 'check this setting: practice'; end if;
  if practice is not null and not private.class_chart_ok(practice) then
    raise exception 'check this setting: practice';
  end if;
  if answer is not null and (
    practice is null or not private.class_chart_ok(answer)
    or not private.class_same_chart(answer, practice)
  ) then raise exception 'check this setting: answer'; end if;

  select * into was from private.class_lessons l where l.task_id = task;
  if found and exists (select 1 from private.class_marks m where m.task_id = task) and (
    was.practice is distinct from practice or was.answer is distinct from answer
  ) then raise exception 'students already marked this chart'; end if;

  insert into private.class_lessons as l (task_id, words, example, practice, answer)
    values (task, words, example, practice, answer)
    on conflict (task_id) do update set words = excluded.words, example = excluded.example,
      practice = excluded.practice, answer = excluded.answer, changed_at = now();
end $$;

-- The lesson, for the mentor and for students inside once it has started. A student gets
-- the mentor's answer only after sending their own marks: thinking first is the point.
-- `has_answer` says that there is one to look forward to.
create function public.class_lesson_read(task uuid)
returns table (words text, example jsonb, practice jsonb, answer jsonb, has_answer boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t private.class_tasks;
  is_mentor boolean;
  has_sent boolean;
begin
  if me is null then raise exception 'not allowed'; end if;
  select * into t from private.class_tasks x where x.id = task;
  if not found then raise exception 'not allowed'; end if;
  is_mentor := exists (select 1 from public.classes c where c.id = t.class_id and c.owner = me);
  if not is_mentor and not (private.in_class(t.class_id) and t.starts_at <= now()) then
    raise exception 'not allowed';
  end if;
  has_sent := exists (select 1 from private.class_marks m where m.task_id = task and m.student = me);
  return query
    select l.words, l.example, l.practice,
      case when is_mentor or has_sent then l.answer end, l.answer is not null
    from private.class_lessons l where l.task_id = task;
end $$;

-- -------------------------------------------------------------------- marks --

-- A student sends what they marked, once. Answers in one word. Not again: after this
-- they may see the mentor's answer.
create function public.class_marks_send(task uuid, chart jsonb, note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t private.class_tasks;
  l private.class_lessons;
begin
  if me is null then raise exception 'not allowed'; end if;
  select * into t from private.class_tasks x where x.id = task;
  if not found or not private.in_class(t.class_id) then return 'gone'; end if;
  -- Held still, so the mentor can't change the chart under marks being sent.
  perform 1 from public.classes c where c.id = t.class_id for update;
  select * into l from private.class_lessons x where x.task_id = task;
  if not found or l.practice is null then return 'gone'; end if;
  if t.starts_at > now() then return 'early'; end if;
  if t.due_at < now() then return 'late'; end if;
  if not private.class_chart_ok(chart) or not private.class_same_chart(chart, l.practice) then
    return 'odd';
  end if;
  if jsonb_array_length(chart -> 'drawings') = 0 and jsonb_array_length(chart -> 'indicators') = 0 then
    return 'empty';
  end if;
  if note is null or not private.class_words_ok(note, 0, 1000) then return 'text'; end if;
  insert into private.class_marks (task_id, student, chart, note) values (task, me, chart, note)
    on conflict do nothing;
  return case when found then 'ok' else 'sent' end;
end $$;

-- The mentor sees everyone's marks; a student sees only their own.
create function public.class_marks_read(task uuid)
returns table (student uuid, chart jsonb, note text, sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t private.class_tasks;
  is_mentor boolean;
begin
  if me is null then raise exception 'not allowed'; end if;
  select * into t from private.class_tasks x where x.id = task;
  if not found then raise exception 'not allowed'; end if;
  is_mentor := exists (select 1 from public.classes c where c.id = t.class_id and c.owner = me);
  if not is_mentor and not private.in_class(t.class_id) then raise exception 'not allowed'; end if;
  return query
    select m.student, m.chart, m.note, m.sent_at from private.class_marks m
    where m.task_id = task and (is_mentor or m.student = me)
    order by m.sent_at, m.student;
end $$;

-- -------------------------------------------------------------- who can call --

-- Postgres lets everyone call a new function, so take that away first.
revoke all on function
  private.class_order_types_ok(jsonb), private.class_problem(jsonb),
  private.class_task_problem(jsonb), private.class_words_ok(text, int, int),
  private.class_chart_ok(jsonb), private.class_same_chart(jsonb, jsonb),
  public.class_trade_open(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb, text
  ),
  public.class_trades_read(uuid, timestamptz, uuid),
  public.class_lesson_save(uuid, text, jsonb, jsonb, jsonb), public.class_lesson_read(uuid),
  public.class_marks_send(uuid, jsonb, text), public.class_marks_read(uuid)
from public, anon, authenticated;

-- Signed-in people only. Each function then checks whose class it is.
grant execute on function
  public.class_trade_open(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb, text
  ),
  public.class_trades_read(uuid, timestamptz, uuid),
  public.class_lesson_save(uuid, text, jsonb, jsonb, jsonb), public.class_lesson_read(uuid),
  public.class_marks_send(uuid, jsonb, text), public.class_marks_read(uuid)
to authenticated;
