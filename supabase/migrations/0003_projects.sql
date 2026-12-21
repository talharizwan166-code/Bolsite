-- 0003_projects: BolSite projects saved in the cloud (one row per site). Safe to run more than once.
-- (The build doc calls this 0002_projects; 0002 was used for the profiles grants fix.)

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  -- The SiteSchema JSON. Validated with Zod on the server before every write; capped at ~1 MB here as a backstop.
  site jsonb not null check (octet_length(site::text) <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published boolean not null default false,
  -- Public address /s/<slug> (Week 10). Lowercase letters, numbers and dashes, 3-40 chars.
  slug text unique check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$')
);

create index if not exists projects_owner_id_idx on public.projects (owner_id, updated_at desc);
-- The unique constraint on slug already creates an index for slug lookups.

alter table public.projects enable row level security;

drop policy if exists "projects: owner can read" on public.projects;
create policy "projects: owner can read" on public.projects
  for select to authenticated using ((select auth.uid()) = owner_id);

drop policy if exists "projects: owner can insert" on public.projects;
create policy "projects: owner can insert" on public.projects
  for insert to authenticated with check ((select auth.uid()) = owner_id);

drop policy if exists "projects: owner can update" on public.projects;
create policy "projects: owner can update" on public.projects
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "projects: owner can delete" on public.projects;
create policy "projects: owner can delete" on public.projects
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Grants. Browsers (authenticated) may read and delete their own rows directly. Inserts and updates go
-- through BolSite's /api/projects routes, which validate the site JSON with Zod and then write with the
-- service role (owner checked in code), so the browser cannot skip validation. The insert/update policies
-- above stay as a backstop in case those grants are ever added.
revoke all on public.projects from anon, authenticated;
grant select, delete on public.projects to authenticated;
grant select, insert, update, delete on public.projects to service_role;

notify pgrst, 'reload schema';
