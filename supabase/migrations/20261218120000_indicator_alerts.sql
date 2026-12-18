-- Indicator alerts on your phone ("RSI fell below 30 on BTC").
--
-- The minute watcher gains a third job. Two functions, locked the same way as
-- hunt_fetch / hunt_save: they answer only to the watcher's secret and reach
-- only these items. No table, column or row-level security policy changes,
-- and Hunt's own functions are left as they are.

-- The alerts of everyone with at least one push device saved.
create or replace function public.indicator_fetch(secret text)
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
        'jaguar-indicator-alerts', 'jaguar-heartbeat',
        'server:push-devices', 'server:indicator-sent'
      )
      -- The app keeps 30 short alerts; anything this big is damaged or abuse.
      and length(d.value) <= 100000
      and exists (
        select 1 from public.user_data a
        where a.user_id = d.user_id and a.key = 'jaguar-indicator-alerts'
          and a.value like '[{%'
      )
      and exists (
        select 1 from public.user_data p
        where p.user_id = d.user_id and p.key = 'server:push-devices'
          and p.value like '%"endpoint"%'
      );
end $$;

-- Save one of those items, only if nobody changed it since it was read
-- (expected = its updated_at then; null = it didn't exist yet).
create or replace function public.indicator_save(
  secret text, uid uuid, k text, v text, expected timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n int := 0;
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  if k is null
    or k not in ('jaguar-indicator-alerts', 'server:push-devices', 'server:indicator-sent') then
    raise exception 'not allowed';
  end if;
  if uid is null or v is null or length(v) > 100000 then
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

revoke all on function public.indicator_fetch(text) from public;
revoke all on function public.indicator_save(text, uuid, text, text, timestamptz) from public;
grant execute on function public.indicator_fetch(text) to anon, authenticated;
grant execute on function public.indicator_save(text, uuid, text, text, timestamptz)
  to anon, authenticated;
