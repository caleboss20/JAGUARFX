-- Let signed-in people use the cloud-save table from the app.
-- New Supabase projects don't open new tables to the app by themselves; the
-- row rules in 20261205100000_cloud_save.sql still limit everyone to their own rows.
grant select, insert, update, delete on table public.user_data to authenticated;
