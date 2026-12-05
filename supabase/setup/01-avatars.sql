-- Profile pictures: run once in Supabase → SQL Editor → New query → paste → Run.
-- Creates a public "avatars" bucket (pictures up to 1 MB, images only) where
-- each person can only add, change or delete the picture in their own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "Anyone can see profile pictures"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "You can add your own picture"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "You can change your own picture"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "You can delete your own picture"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
