-- Hunt on the server: alerts on your phone while no Jaguar tab is open.
--
-- The minute watcher (/api/watch, called by pg_cron with the secret in
-- private.watch_config) gains a second job: for people who turned on push
-- alerts, check their Hunt setups when a candle closes and send an alert.
--
-- Two functions, locked the same way as watch_fetch / watch_save: they only
-- answer to the watcher's secret, and they reach only Hunt's own items.
-- No table, column or row-level security policy changes.
--
-- Reasons (CLAUDE.md asks for one before any database change):
--   * watch_fetch only returns trading accounts with open trades, so it
--     can't see Hunt's setups or the devices to alert.
--   * hunt_save can only write three named items, never anything else.

-- Hunt's items for everyone with at least one push device saved.
create or replace function public.hunt_fetch(secret text)
returns table (user_id uuid, key text, value text, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  return query
    select d.user_id, d.key, d.value, d.updated_at
    from public.user_data d
    where d.key in (
        'jaguar-hunt-setups', 'jaguar-hunt-matches', 'jaguar-hunt-on',
        'jaguar-hunt-min-rr', 'jaguar-hunt-min-likely', 'jaguar-hunt-trend',
        'jaguar-hunt-stop-rule', 'jaguar-hunt-stop-pips', 'jaguar-hunt-stop-pct',
        'jaguar-heartbeat', 'server:push-devices', 'server:hunt-sent'
      )
      -- An item this big is damaged or abuse; reading it every minute would
      -- slow the watcher for everyone (Hunt's own items are far smaller).
      and length(d.value) <= 5000000
      and exists (
        select 1 from public.user_data p
        where p.user_id = d.user_id
          and p.key = 'server:push-devices'
          and p.value like '%"endpoint"%'
      );
end $$;

-- Save one of Hunt's items, only if nobody changed it since it was read
-- (expected = its updated_at then; null = it didn't exist yet).
create or replace function public.hunt_save(
  secret text, uid uuid, k text, v text, expected timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n int := 0;
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  if k not in ('jaguar-hunt-matches', 'server:push-devices', 'server:hunt-sent') then
    raise exception 'not allowed';
  end if;
  if uid is null or v is null or length(v) > 1000000 then
    raise exception 'not allowed';
  end if;
  if expected is null then
    insert into public.user_data (user_id, key, value) values (uid, k, v)
      on conflict (user_id, key) do nothing;
  else
    update public.user_data set value = v
      where user_id = uid and key = k and updated_at = expected;
  end if;
  get diagnostics n = row_count;
  return n > 0; -- false: the app saved something newer, so try again next minute
end $$;

revoke all on function public.hunt_fetch(text) from public;
revoke all on function public.hunt_save(text, uuid, text, text, timestamptz) from public;
grant execute on function public.hunt_fetch(text) to anon, authenticated;
grant execute on function public.hunt_save(text, uuid, text, text, timestamptz) to anon, authenticated;
