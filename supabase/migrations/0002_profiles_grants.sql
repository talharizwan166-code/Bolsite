-- 0002_profiles_grants: this Supabase project does not grant table privileges to the API roles by default,
-- so RLS policies alone are not enough. Give each role only what it needs. Safe to run more than once.
-- From now on every migration grants its own tables explicitly.

-- Signed-in users: read and update their own row (RLS in 0001 limits them to it).
grant select, update (display_name) on public.profiles to authenticated;

-- Server-side admin code (lib/supabase/admin.ts). service_role bypasses RLS.
grant select, insert, update, delete on public.profiles to service_role;

-- anon gets nothing on profiles.
revoke all on public.profiles from anon;

notify pgrst, 'reload schema';
