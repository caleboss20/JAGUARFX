-- Security hardening (docs/SECURITY.md S6 and S7). NOT applied until the founder approves.
--
-- 1. Profile pictures: anyone could LIST the bucket, which shows every
--    account's ID. A public bucket serves each picture by its address without
--    a select policy, so listing is limited to your own folder (the app's
--    upload with upsert needs to see its own file).
-- 2. Cloud save: one account could store unlimited data. Caps: a value of
--    5 MB (more than a browser can hold for one key), a key of 200
--    characters, and 500 rows an account (Jaguar uses well under 100).
--    Existing rows are not touched by the checks (NOT VALID), so nobody's
--    saved data is refused or lost; new writes must fit.

-- 1. -----------------------------------------------------------------------
drop policy if exists "Anyone can see profile pictures" on storage.objects;
drop policy if exists "You can see your own picture" on storage.objects;
create policy "You can see your own picture" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2. -----------------------------------------------------------------------
alter table public.user_data
  drop constraint if exists user_data_value_size,
  drop constraint if exists user_data_key_size;
alter table public.user_data
  add constraint user_data_value_size check (length(value) <= 5000000) not valid,
  add constraint user_data_key_size check (length(key) between 1 and 200) not valid;

create or replace function public.user_data_row_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.user_data where user_id = new.user_id) >= 500 then
    raise exception 'Too much saved data for one account';
  end if;
  return new;
end $$;
revoke all on function public.user_data_row_limit() from public, anon, authenticated;

drop trigger if exists user_data_row_limit on public.user_data;
create trigger user_data_row_limit before insert on public.user_data
  for each row execute function public.user_data_row_limit();
