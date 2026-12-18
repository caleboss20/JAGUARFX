-- NOT APPLIED YET: waiting for the founder's yes.
--
-- Assignments, trades and photos in a class (docs/CLASS_TRADES_PLAN.md).
-- Comes after 20261218150000_class_joining.sql and 20261218130000_trade_checks.sql.
-- Checked by supabase/check_class_trades.mjs.
--
--   private.class_tasks    assignments, each with its own copy of the rules
--   private.class_trades   trades students made for an assignment
--   public.class_members   gains: the level a mentor put a student on, and "show my photo"
--   public.classes         gains: the mentor's "show my photo"
--
-- Nobody reads or writes the two new tables from the app. Everything goes through
-- a function below that checks who is asking first. The mentor gets the class's
-- trades and nothing else: no account name, no balance, no other trade.
--
-- What a trade is worth: a student's browser reports it, so its owner could make
-- one up. Jaguar's server keeps its own record of every trade (trade_checks), and
-- class_trades_read compares the two. Past charts stay out of this file: their
-- hidden candles need a design of their own.

-- ------------------------------------------------------------------ tables --

create table private.class_tasks (
  id uuid primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  settings jsonb not null,
  starts_at timestamptz not null,
  due_at timestamptz not null,
  made_at timestamptz not null default now()
);
create index class_tasks_class on private.class_tasks (class_id);

create table private.class_trades (
  student uuid not null references auth.users (id) on delete cascade,
  -- Where the trade is in the student's own save. Never shown to the mentor.
  account_key text not null,
  trade_id text not null,
  id uuid not null unique default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  task_id uuid not null references private.class_tasks (id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  strategy text,
  entry double precision not null,
  stop double precision,
  target double precision,
  -- In % of the balance when it opened; null without a stop.
  risk_pct double precision,
  balance double precision not null,
  opened_at timestamptz not null,
  replies jsonb not null,
  exit double precision,
  pnl double precision,
  closed_at timestamptz,
  changed_at timestamptz not null default now(),
  -- One trade counts in one class only.
  primary key (student, account_key, trade_id)
);
create index class_trades_changed on private.class_trades (class_id, changed_at, id);
create index class_trades_task on private.class_trades (task_id, student);

-- The mentor's latest placing by hand. `level_at` null: none. `level_id` null
-- beside a date: every level finished.
alter table public.class_members
  add column level_id text,
  add column level_at timestamptz,
  -- Null: no photo. Otherwise when it was switched on, so browsers know to fetch it again.
  add column photo_at timestamptz;
alter table public.classes add column photo_at timestamptz;

alter table private.class_tasks enable row level security;
alter table private.class_trades enable row level security;
revoke all on private.class_tasks, private.class_trades from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers --

-- Is the person asking inside this class right now?
create function private.in_class(class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_members m
    where m.class_id = class and m.student = (select auth.uid()) and m.status = 'in'
  )
$$;

-- A number in range. With `may_be_off`, null is fine too: that rule is switched off.
create function private.class_number_ok(v jsonb, lowest numeric, highest numeric, may_be_off boolean)
returns boolean language sql immutable set search_path = '' as $$
  select case jsonb_typeof(v)
    when 'number' then (v #>> '{}')::numeric between lowest and highest
    when 'null' then may_be_off
    else false end -- also when it is missing
$$;

-- A price or an amount of money. NaN and infinity are numbers to Postgres, and fail here.
create function private.class_amount_ok(n double precision) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(n > 0 and n < 1e12, false)
$$;

-- Says what is wrong with an assignment, or null when it is fine. The same limits
-- as assignmentProblems and ruleProblems in features/classes.
create function private.class_task_problem(s jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare
  known constant text[] := array[
    'title', 'symbol', 'trades', 'startsAt', 'dueAt', 'questions', 'chart', 'maxRiskPct',
    'maxDailyLossPct', 'maxTradesPerDay', 'needStop', 'minReward', 'hours', 'side', 'strict',
    'countBroken', 'timeZone'
  ];
  rules constant text[] := array[
    'noStop', 'risk', 'side', 'reward', 'tooMany', 'dayLoss', 'hours'
  ];
  -- Milliseconds, as the app writes dates: the years 2020 to 2100.
  first_ms constant numeric := 1577836800000;
  last_ms constant numeric := 4102444800000;
begin
  if s is null or jsonb_typeof(s) <> 'object' or length(s::text) > 8000 then return 'settings'; end if;
  if exists (select 1 from jsonb_object_keys(s) k where k <> all (known)) then return 'unknown'; end if;
  if coalesce(s -> 'chart', 'null'::jsonb) <> 'null'::jsonb then return 'chart'; end if;
  if jsonb_typeof(s -> 'title') is distinct from 'string'
    or not private.class_text_ok(s ->> 'title', 2, 60) then return 'title'; end if;
  if jsonb_typeof(s -> 'symbol') is distinct from 'string'
    or s ->> 'symbol' !~ '^[A-Za-z0-9_]{2,20}$' then return 'symbol'; end if;
  -- Every other piece of text, however deep.
  if exists (
    select 1 from jsonb_path_query(s, 'strict $.** ? (@.type() == "string")') v
    where not private.class_text_ok(v #>> '{}', 0, 120)
  ) then return 'text'; end if;

  if not private.class_number_ok(s -> 'trades', 1, 500, false) then return 'trades'; end if;
  if (s ->> 'trades')::numeric % 1 <> 0 then return 'trades'; end if;
  if not private.class_number_ok(s -> 'startsAt', first_ms, last_ms, false) then return 'startsAt'; end if;
  if not private.class_number_ok(s -> 'dueAt', first_ms, last_ms, false) then return 'dueAt'; end if;
  if (s ->> 'dueAt')::numeric <= (s ->> 'startsAt')::numeric then return 'dueAt'; end if;

  if not private.class_number_ok(s -> 'maxRiskPct', 0.1, 100, true) then return 'maxRiskPct'; end if;
  if not private.class_number_ok(s -> 'maxDailyLossPct', 0.1, 100, true) then
    return 'maxDailyLossPct';
  end if;
  if not private.class_number_ok(s -> 'maxTradesPerDay', 1, 100, true) then
    return 'maxTradesPerDay';
  end if;
  if not private.class_number_ok(s -> 'minReward', 0.1, 20, true) then return 'minReward'; end if;
  if jsonb_typeof(s -> 'needStop') is distinct from 'boolean' then return 'needStop'; end if;
  if jsonb_typeof(s -> 'countBroken') is distinct from 'boolean' then return 'countBroken'; end if;
  if jsonb_typeof(s -> 'timeZone') is distinct from 'string' then return 'timeZone'; end if;
  if s -> 'side' is null or s -> 'side' not in ('null'::jsonb, '"buy"'::jsonb, '"sell"'::jsonb) then
    return 'side';
  end if;
  if jsonb_typeof(s -> 'strict') is distinct from 'array' then return 'strict'; end if;
  if exists (
    select 1 from jsonb_array_elements(s -> 'strict') r
    where jsonb_typeof(r) <> 'string' or (r #>> '{}') <> all (rules)
  ) then return 'strict'; end if;
  if coalesce(jsonb_typeof(s -> 'hours'), '') not in ('null', 'array') then return 'hours'; end if;
  if jsonb_typeof(s -> 'hours') = 'array' then
    if jsonb_array_length(s -> 'hours') not between 1 and 10 then return 'hours'; end if;
  end if;
  if jsonb_typeof(s -> 'questions') is distinct from 'array' then return 'questions'; end if;
  if jsonb_array_length(s -> 'questions') > 6 then return 'questions'; end if;
  if exists (
    select 1 from jsonb_array_elements(s -> 'questions') q where jsonb_typeof(q) <> 'string'
  ) then return 'questions'; end if;
  return null;
end $$;

-- -------------------------------------------------------------- assignments --

-- Give the class an assignment. Sending the same one twice changes nothing. One
-- that was sent never changes: trades are judged by the rules they were made under.
create function public.class_task_add(class uuid, task uuid, new_settings jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  wrong text := private.class_task_problem(new_settings);
  was private.class_tasks;
  most_tasks constant int := 500;
begin
  -- Also holds the class still, so the limit can't be passed by asking twice at once.
  perform private.own_class(class);
  if task is null then raise exception 'not allowed'; end if;
  if wrong is not null then raise exception 'check this setting: %', wrong; end if;
  select * into was from private.class_tasks t where t.id = task;
  if found then
    if was.class_id = class and was.settings = new_settings then return; end if;
    raise exception 'not allowed';
  end if;
  if (select count(*) from private.class_tasks t where t.class_id = class) >= most_tasks then
    raise exception 'too many assignments';
  end if;
  insert into private.class_tasks (id, class_id, settings, starts_at, due_at) values (
    task, class, new_settings,
    to_timestamp((new_settings ->> 'startsAt')::numeric / 1000),
    to_timestamp((new_settings ->> 'dueAt')::numeric / 1000)
  );
end $$;

-- Only before it starts: after that, students' trades belong to it.
create function public.class_task_cancel(class uuid, task uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.own_class(class);
  delete from private.class_tasks t
    where t.id = task and t.class_id = class and t.starts_at > now();
  return found;
end $$;

-- The mentor sees every assignment; a student inside sees those that have started.
create function public.class_tasks_read(class uuid)
returns table (id uuid, settings jsonb, made_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  is_mentor boolean := exists (
    select 1 from public.classes c where c.id = class and c.owner = (select auth.uid())
  );
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  return query
    select t.id, t.settings, t.made_at from private.class_tasks t
    where t.class_id = class and (is_mentor or t.starts_at <= now())
    order by t.starts_at desc, t.id;
end $$;

-- ------------------------------------------------------------------- trades --

-- A student reports a trade they opened for an assignment. Answers in one word.
-- What is written here never changes: no moving the stop or the answers later.
create function public.class_trade_open(
  task uuid, account text, trade text, market text, way text, setup text,
  entry double precision, stop double precision, target double precision,
  risk double precision, balance double precision, opened timestamptz, replies jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t private.class_tasks;
  since timestamptz;
  was private.class_trades;
  up constant int := case way when 'buy' then 1 else -1 end;
  clock_slack constant interval := interval '1 minute'; -- a device's clock is never exact
  most_trades constant int := 1000; -- one student, one assignment
begin
  if me is null then raise exception 'not allowed'; end if;
  select * into t from private.class_tasks x where x.id = task;
  if not found then return 'gone'; end if;
  select m.decided_at into since from public.class_members m
    where m.class_id = t.class_id and m.student = me and m.status = 'in';
  if not found then return 'gone'; end if;

  if coalesce(account, '') !~ '^jaguar-paper-v1(:[A-Za-z0-9_-]{1,64})?$'
    or coalesce(trade, '') !~ '^[A-Za-z0-9_-]{1,100}$'
    or coalesce(market, '') !~ '^[A-Za-z0-9_]{2,20}$'
    or coalesce(way, '') not in ('buy', 'sell')
    or (setup is not null and not private.class_text_ok(setup, 1, 30))
    or not private.class_amount_ok(entry)
    or not private.class_amount_ok(balance)
    or (stop is null) <> (risk is null)
  then return 'odd'; end if;
  if stop is not null and not (
    private.class_amount_ok(stop) and private.class_amount_ok(risk) and (entry - stop) * up > 0
  ) then return 'odd'; end if;
  if target is not null and not (private.class_amount_ok(target) and (target - entry) * up > 0) then
    return 'odd';
  end if;
  if jsonb_typeof(replies) is distinct from 'array' then return 'odd'; end if;
  if jsonb_array_length(replies) > 6 then return 'odd'; end if;
  if exists (
    select 1 from jsonb_array_elements(replies) r
    where jsonb_typeof(r) <> 'string' or not private.class_text_ok(r #>> '{}', 0, 500)
  ) then return 'text'; end if;

  -- Sent again after a lost connection: fine, and nothing changes.
  select * into was from private.class_trades x
    where x.student = me and x.account_key = account and x.trade_id = trade;
  if found then return case when was.task_id = t.id then 'ok' else 'taken' end; end if;

  if opened is null or opened > now() + clock_slack then return 'clock'; end if;
  if opened < greatest(t.starts_at, since) - clock_slack then return 'early'; end if;
  if opened > t.due_at then return 'late'; end if;
  if (select count(*) from private.class_trades x where x.task_id = t.id and x.student = me)
    >= most_trades then return 'full'; end if;

  insert into private.class_trades (
    student, account_key, trade_id, class_id, task_id, symbol, side, strategy, entry, stop, target,
    risk_pct, balance, opened_at, replies
  ) values (
    me, account, trade, t.class_id, t.id, market, way, setup, entry, stop, target,
    risk / balance * 100, balance, least(opened, now()), replies
  ) on conflict do nothing;
  return 'ok';
end $$;

-- And its end, once. Someone who left the class shows the mentor nothing new.
create function public.class_trade_close(
  account text, trade text, exit_price double precision, result double precision, closed timestamptz
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t private.class_trades;
  clock_slack constant interval := interval '1 minute';
begin
  if me is null then raise exception 'not allowed'; end if;
  select * into t from private.class_trades x
    where x.student = me and x.account_key = account and x.trade_id = trade for update;
  if not found or not private.in_class(t.class_id) then return 'gone'; end if;
  if t.closed_at is not null then return 'ok'; end if;
  if not private.class_amount_ok(exit_price)
    or not coalesce(result > -1e12 and result < 1e12, false) then return 'odd'; end if;
  if closed is null or closed > now() + clock_slack or closed < t.opened_at - clock_slack then
    return 'clock';
  end if;
  update private.class_trades x
    set exit = exit_price, pnl = result, changed_at = now(),
      closed_at = greatest(least(closed, now()), x.opened_at)
    where x.id = t.id;
  return 'ok';
end $$;

-- What Jaguar's own record says about a trade. The same verdicts as standingOf in
-- features/security/trade-checks.ts: change them together.
--   proven     seen opening and closing as it happened, at real prices, and it adds up
--   late       the prices are real, but Jaguar didn't see it in time
--   wrong      the record says something else
--   unchecked  the prices couldn't be looked up
--   checking   still open, or not looked at yet
-- It covers the times, the prices and the profit in money. The stop and the
-- balance (so the %) are the student's word, fixed at the moment of opening.
create function private.class_trade_standing(t private.class_trades) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.trade_checks;
  seen_soon_ms constant int := 180000; -- SEEN_SOON_MS
  near constant double precision := 1e-9; -- the same number, allowing for how it is stored
begin
  if t.closed_at is null then return 'checking'; end if;
  select * into c from public.trade_checks x
    where x.user_id = t.student and x.account_key = t.account_key and x.trade_id = t.trade_id;
  if not found then return 'checking'; end if;
  if c.prices is not distinct from 'wrong' or c.result is not distinct from 'wrong'
    or c.symbol <> t.symbol or c.side <> t.side
    or abs(c.entry - t.entry) > abs(c.entry) * near then return 'wrong'; end if;
  if c.prices is null or c.closed_at is null then return 'checking'; end if;
  if c.exit is null or c.pnl is null or abs(c.exit - t.exit) > abs(c.exit) * near
    or abs(c.pnl - t.pnl) > abs(c.pnl) * near then return 'wrong'; end if;
  if c.prices <> 'ok' or c.result is distinct from 'ok' then return 'unchecked'; end if;
  if c.open_seen_at - c.opened_at <= seen_soon_ms and c.close_seen_at - c.closed_at <= seen_soon_ms
    -- The times given to the class must be the ones Jaguar's record has.
    and abs(extract(epoch from t.opened_at) * 1000 - c.opened_at) <= seen_soon_ms
    and abs(extract(epoch from t.closed_at) * 1000 - c.closed_at) <= seen_soon_ms
  then return 'proven'; end if;
  return 'late';
end $$;

-- The mentor gets every trade of the class; a student gets their own. Oldest
-- change first, a page at a time: ask again from the last row's changed_at and
-- id. A verdict can come some minutes after a trade closes without changing the
-- row, so the app asks again for the last day.
create function public.class_trades_read(
  class uuid, since timestamptz default '-infinity', after_id uuid default null
) returns table (
  id uuid, student uuid, task_id uuid, symbol text, side text, strategy text,
  entry double precision, stop double precision, target double precision,
  risk_pct double precision, reward double precision, result_pct double precision,
  exit double precision, opened_at timestamptz, closed_at timestamptz, replies jsonb,
  standing text, changed_at timestamptz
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
      private.class_trade_standing(t), t.changed_at
    from private.class_trades t
    where t.class_id = class and (is_mentor or t.student = me)
      and (
        t.changed_at > coalesce(since, '-infinity')
        or (t.changed_at = since and (after_id is null or t.id > after_id))
      )
    order by t.changed_at, t.id
    limit page;
end $$;

-- ------------------------------------------------------------------- levels --

-- Put a student on a level by hand (`level` null: finished them all). `placed`
-- null takes the placing away again.
create function public.class_place(class uuid, who uuid, level text, placed timestamptz)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.own_class(class);
  if level is not null and not private.class_text_ok(level, 1, 60) then
    raise exception 'check this setting: level';
  end if;
  update public.class_members m
    set level_id = case when placed is not null then level end,
      level_at = case when placed is not null then least(placed, now()) end
    where m.class_id = class and m.student = who and m.status = 'in';
  return found;
end $$;

-- ------------------------------------------------------------------- photos --

-- Show my profile photo in this class, or stop. Only yes or no is kept: every
-- profile photo has the same address, made from the person's own id, so nobody
-- can put another person's photo or an outside address here. Always a choice.
create function public.class_show_photo(class uuid, show boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not allowed'; end if;
  update public.classes c set photo_at = case when show then now() end
    where c.id = class and c.owner = me;
  update public.class_members m set photo_at = case when show then now() end
    where m.class_id = class and m.student = me and m.status in ('waiting', 'in');
end $$;

-- As before, and the photo goes too.
create or replace function public.class_leave(class uuid) returns void
language sql security definer set search_path = '' as $$
  update public.class_members m set status = 'left', decided_at = now(), photo_at = null
  where m.class_id = class and m.student = (select auth.uid()) and m.status in ('waiting', 'in')
$$;

-- The mentor's photo for students: whose, and since when. Null when it is switched off.
create function private.class_mentor_photo(c public.classes) returns jsonb
language sql immutable set search_path = '' as $$
  select case when c.photo_at is not null
    then jsonb_build_object('person', c.owner, 'at', c.photo_at) end
$$;

-- As before, with the mentor's photo.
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
    'mine', c.owner = me,
    'status', (
      select m.status from public.class_members m where m.class_id = c.id and m.student = me
    )
  );
end $$;

-- As before, with the mentor's photo. A new column needs the function made again.
drop function public.class_mine();
create function public.class_mine()
returns table (class_id uuid, status text, card jsonb, photo jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, m.status, private.class_card(c.settings), private.class_mentor_photo(c)
  from public.class_members m join public.classes c on c.id = m.class_id
  where m.student = (select auth.uid()) and m.status in ('waiting', 'in')
$$;

-- -------------------------------------------------------------- who can call --

-- Postgres lets everyone call a new function, so take that away first.
revoke all on function
  private.in_class(uuid), private.class_number_ok(jsonb, numeric, numeric, boolean),
  private.class_amount_ok(double precision), private.class_task_problem(jsonb),
  private.class_trade_standing(private.class_trades), private.class_mentor_photo(public.classes),
  public.class_task_add(uuid, uuid, jsonb), public.class_task_cancel(uuid, uuid),
  public.class_tasks_read(uuid),
  public.class_trade_open(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb
  ),
  public.class_trade_close(text, text, double precision, double precision, timestamptz),
  public.class_trades_read(uuid, timestamptz, uuid),
  public.class_place(uuid, uuid, text, timestamptz),
  public.class_show_photo(uuid, boolean), public.class_mine()
from public, anon, authenticated;

-- Signed-in people only. Each function then checks whose class it is.
grant execute on function
  public.class_task_add(uuid, uuid, jsonb), public.class_task_cancel(uuid, uuid),
  public.class_tasks_read(uuid),
  public.class_trade_open(
    uuid, text, text, text, text, text, double precision, double precision, double precision,
    double precision, double precision, timestamptz, jsonb
  ),
  public.class_trade_close(text, text, double precision, double precision, timestamptz),
  public.class_trades_read(uuid, timestamptz, uuid),
  public.class_place(uuid, uuid, text, timestamptz),
  public.class_show_photo(uuid, boolean), public.class_mine()
to authenticated;
