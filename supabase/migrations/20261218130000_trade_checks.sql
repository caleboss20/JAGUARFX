-- Server-checked results (docs/SECURITY.md S10).
--
-- Trades are worked out in the browser, so their owner can edit them. This
-- table is Jaguar's own record: when the server first saw each trade open and
-- closed (by the server's clock), the numbers it saw, and its verdict. You can
-- read your own rows; nobody can write any from the app, not even their own.
-- Only checks_save writes, and it answers only to the minute watcher's secret.

create table if not exists public.trade_checks (
  user_id uuid not null references auth.users (id) on delete cascade,
  account_key text not null,
  trade_id text not null,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  entry double precision not null,
  size double precision not null,
  -- What the trade says (ms), and when the server first saw it (ms, server clock).
  opened_at bigint not null,
  open_seen_at bigint,
  exit double precision,
  pnl double precision,
  closed_at bigint,
  close_seen_at bigint,
  -- The verdict, once the prices of its minutes are known.
  prices text check (prices in ('ok', 'wrong', 'unchecked')),
  result text check (result in ('ok', 'wrong', 'unchecked')),
  note text,
  created_at timestamptz not null default now(),
  primary key (user_id, account_key, trade_id)
);

alter table public.trade_checks enable row level security;
revoke all on public.trade_checks from public, anon, authenticated;
grant select on public.trade_checks to authenticated;

drop policy if exists "You can read your own checks" on public.trade_checks;
create policy "You can read your own checks" on public.trade_checks
  for select to authenticated using ((select auth.uid()) = user_id);

-- The saved version of each account the server has finished looking at.
create table if not exists private.check_marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  looked_at timestamptz not null,
  primary key (user_id, key)
);

-- Trades to look at: open ones not seen before, and closed ones with no
-- verdict yet. Only the numbers the check needs leave the database: never
-- notes, tags or the rest of the account.
create or replace function public.checks_fetch(secret text)
returns table (user_id uuid, key text, updated_at timestamptz, trades jsonb, more boolean)
language plpgsql security definer set search_path = '' as $$
declare
  -- Work in one minute: accounts in all, accounts a person, and trades an account.
  max_accounts constant int := 50;
  max_per_person constant int := 5;
  max_trades constant int := 20;
  -- A closed trade the server never saw open is only looked at this soon after
  -- (ms): years of old trades aren't all checked the first time.
  fresh_ms constant numeric := 86400000;
  now_ms numeric := extract(epoch from now()) * 1000;
  r record;
  account jsonb;
  found_trades jsonb;
  n int;
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  for r in
    select x.uid, x.k, x.v, x.at
    from (
      select d.user_id as uid, d.key as k, d.value as v, d.updated_at as at,
        row_number() over (partition by d.user_id order by d.updated_at) as nth
      from public.user_data d
      left join private.check_marks m on m.user_id = d.user_id and m.key = d.key
      where d.key ~ '^jaguar-paper-v1(:[A-Za-z0-9_-]{1,64})?$'
        and d.updated_at > coalesce(m.looked_at, now() - interval '1 day')
    ) x
    where x.nth <= max_per_person
    order by x.at
    limit max_accounts
  loop
    begin
      account := r.v::jsonb;
      select jsonb_agg(q.item), count(*) into found_trades, n from (
        select jsonb_build_object(
          'open', t.is_open,
          'known', case when c.trade_id is null then null else to_jsonb(c) - 'user_id' end,
          'trade', (
            select jsonb_object_agg(f.key, f.value) from jsonb_each(t.j) f
            where f.key in (
              'id', 'symbol', 'side', 'size', 'startSize', 'entry', 'exit', 'openedAt',
              'closedAt', 'pnl', 'fees', 'swap', 'parts'
            )
          )
        ) as item
        from (
          select p as j, true as is_open
          from jsonb_array_elements(
            case when jsonb_typeof(account -> 'positions') = 'array'
              then account -> 'positions' else '[]'::jsonb end) p
          union all
          select p, false
          from jsonb_array_elements(
            case when jsonb_typeof(account -> 'closed') = 'array'
              then account -> 'closed' else '[]'::jsonb end) p
        ) t
        left join public.trade_checks c
          on c.user_id = r.uid and c.account_key = r.k and c.trade_id = t.j ->> 'id'
        where jsonb_typeof(t.j) = 'object'
          and length(t.j ->> 'id') between 1 and 100
          and not t.j ? 'imported'
          and case
            when t.is_open then c.trade_id is null
            when c.trade_id is not null then c.prices is null
            else case when jsonb_typeof(t.j -> 'closedAt') = 'number'
              then (t.j ->> 'closedAt')::numeric > now_ms - fresh_ms else false end
          end
        -- New open trades first: how soon they are seen is the whole point.
        order by t.is_open desc, c.trade_id is null desc
        limit max_trades + 1
      ) q;
      user_id := r.uid;
      key := r.k;
      updated_at := r.at;
      trades := coalesce(found_trades, '[]'::jsonb);
      more := n > max_trades;
      return next;
    exception when others then
      -- One damaged account is skipped (an empty list marks it as looked at).
      user_id := r.uid;
      key := r.k;
      updated_at := r.at;
      trades := '[]'::jsonb;
      more := false;
      return next;
    end;
  end loop;
end $$;

-- Save what the server saw. The first sighting and the first verdict stay:
-- nothing already written is ever changed, so a later edit can't replace it.
-- `looked` (the account's updated_at) marks that version as done; null = look again.
create or replace function public.checks_save(
  secret text, uid uuid, k text, looked timestamptz, seen jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  max_kept constant int := 5000; -- trades kept for one person, newest first
  now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  if uid is null or k is null or jsonb_typeof(seen) is distinct from 'array'
    or jsonb_array_length(seen) > 50 then
    raise exception 'not allowed';
  end if;

  insert into public.trade_checks as c (
    user_id, account_key, trade_id, symbol, side, entry, size, opened_at, open_seen_at,
    exit, pnl, closed_at, close_seen_at, prices, result, note
  )
  select uid, k, s.id, s.symbol, s.side, s.entry, s.size, s.opened_at,
    case when s.closed_at is null then now_ms end,
    s.exit, s.pnl, s.closed_at,
    case when s.closed_at is not null then now_ms end,
    s.prices, s.result, left(s.note, 200)
  from jsonb_to_recordset(seen) as s(
    id text, symbol text, side text, entry double precision, size double precision,
    opened_at bigint, exit double precision, pnl double precision, closed_at bigint,
    prices text, result text, note text
  )
  on conflict (user_id, account_key, trade_id) do update set
    exit = case when c.closed_at is null then excluded.exit else c.exit end,
    pnl = case when c.closed_at is null then excluded.pnl else c.pnl end,
    closed_at = coalesce(c.closed_at, excluded.closed_at),
    close_seen_at = coalesce(c.close_seen_at, excluded.close_seen_at),
    prices = coalesce(c.prices, excluded.prices),
    result = coalesce(c.result, excluded.result),
    note = coalesce(c.note, excluded.note);

  if jsonb_array_length(seen) > 0 then
    delete from public.trade_checks d
    where d.user_id = uid and (d.account_key, d.trade_id) in (
      select o.account_key, o.trade_id from public.trade_checks o
      where o.user_id = uid order by o.created_at desc offset max_kept
    );
  end if;

  if looked is not null then
    insert into private.check_marks (user_id, key, looked_at) values (uid, k, looked)
      on conflict (user_id, key) do update
        set looked_at = greatest(private.check_marks.looked_at, excluded.looked_at);
  end if;
end $$;

revoke all on function public.checks_fetch(text) from public;
revoke all on function public.checks_save(text, uuid, text, timestamptz, jsonb) from public;
grant execute on function public.checks_fetch(text) to anon, authenticated;
grant execute on function public.checks_save(text, uuid, text, timestamptz, jsonb)
  to anon, authenticated;
