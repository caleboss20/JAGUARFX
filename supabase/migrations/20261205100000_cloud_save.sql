-- Cloud save, profile pictures and the minute watcher's locked door.

-- ============================================================
-- 1. Cloud save: each person's Jaguar data, one row per saved item
--    (the same items the browser keeps: trades, journal, plans, notes...).
-- ============================================================
create table if not exists public.user_data (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_data enable row level security;

drop policy if exists "You can read your own data" on public.user_data;
create policy "You can read your own data" on public.user_data
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "You can add your own data" on public.user_data;
create policy "You can add your own data" on public.user_data
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "You can change your own data" on public.user_data;
create policy "You can change your own data" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "You can delete your own data" on public.user_data;
create policy "You can delete your own data" on public.user_data
  for delete to authenticated using ((select auth.uid()) = user_id);

-- The server's clock decides "last changed", never the browser's.
create or replace function public.user_data_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch before insert or update on public.user_data
  for each row execute function public.user_data_touch();

-- ============================================================
-- 2. Profile pictures (public bucket; only you can change yours).
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "Anyone can see profile pictures" on storage.objects;
create policy "Anyone can see profile pictures" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "You can add your own picture" on storage.objects;
create policy "You can add your own picture" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "You can change your own picture" on storage.objects;
create policy "You can change your own picture" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "You can delete your own picture" on storage.objects;
create policy "You can delete your own picture" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ============================================================
-- 3. The minute watcher. Supabase calls Jaguar's /api/watch every minute
--    with a secret that only this database knows; the two functions below
--    only answer to that secret. Nothing here is readable from the app.
-- ============================================================
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.watch_config (
  id int primary key default 1 check (id = 1),
  secret text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
);
insert into private.watch_config default values on conflict (id) do nothing;

-- Up to when the watcher has checked each account's prices (ms).
create table if not exists private.watch_marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  checked_to bigint not null,
  primary key (user_id, key)
);

-- Accounts with open trades or pending orders, and when the app last watched them.
create or replace function public.watch_fetch(secret text)
returns table (user_id uuid, key text, value text, updated_at timestamptz, heartbeat timestamptz, checked_to bigint)
language plpgsql security definer set search_path = '' as $$
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  return query
    select d.user_id, d.key, d.value, d.updated_at, hb.updated_at, m.checked_to
    from public.user_data d
    left join public.user_data hb on hb.user_id = d.user_id and hb.key = 'jaguar-heartbeat'
    left join private.watch_marks m on m.user_id = d.user_id and m.key = d.key
    where d.key like 'jaguar-paper-v1%'
      and (d.value like '%"positions":[{%' or d.value like '%"pending":[{%');
end $$;

-- Save what the watcher did, only if the app hasn't changed it meanwhile.
create or replace function public.watch_save(
  secret text, uid uuid, k text, v text, expected timestamptz, checked bigint
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n int := 0;
begin
  if secret is distinct from (select c.secret from private.watch_config c where c.id = 1) then
    raise exception 'not allowed';
  end if;
  if v is not null then
    update public.user_data set value = v
      where user_id = uid and key = k and updated_at = expected;
    get diagnostics n = row_count;
    if n = 0 then
      return false; -- the app saved something newer: check again next minute
    end if;
  end if;
  insert into private.watch_marks (user_id, key, checked_to) values (uid, k, checked)
    on conflict (user_id, key) do update set checked_to = greatest(private.watch_marks.checked_to, excluded.checked_to);
  return true;
end $$;

revoke all on function public.watch_fetch(text) from public;
revoke all on function public.watch_save(text, uuid, text, text, timestamptz, bigint) from public;
grant execute on function public.watch_fetch(text) to anon, authenticated;
grant execute on function public.watch_save(text, uuid, text, text, timestamptz, bigint) to anon, authenticated;

-- Every minute: ask Jaguar to check prices for everyone's open trades.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

select cron.unschedule('jaguar-watch') where exists (select 1 from cron.job where jobname = 'jaguar-watch');
select cron.schedule(
  'jaguar-watch',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://jaguarfx.vercel.app/api/watch',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-watch-secret', (select secret from private.watch_config where id = 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$
);
