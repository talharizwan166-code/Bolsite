-- 0005_submissions: messages, orders and bookings sent from published sites (Weeks 11-12). Safe to run more than once.
-- (The build doc calls this 0003_submissions.) It also adds what Prompt 11.2 needs (email switch, Realtime) and the
-- booking statuses for Prompt 12.1, so those prompts need no extra migration.

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('contact', 'order', 'booking')),
  data jsonb not null check (octet_length(data::text) <= 20000),
  -- new/read/done/spam for every kind; confirmed/cancelled for bookings (Prompt 12.1).
  status text not null default 'new' check (status in ('new', 'read', 'done', 'spam', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  -- Salted SHA-256 of the sender's IP, only for rate limiting. The raw IP is never stored.
  ip_hash text
);

create index if not exists submissions_project_created_idx on public.submissions (project_id, created_at desc);
create index if not exists submissions_ip_created_idx on public.submissions (ip_hash, created_at desc);

alter table public.submissions enable row level security;

-- Owners can read, update (status) and delete submissions of THEIR projects. Nobody inserts directly:
-- inserts only come from BolSite's public API (service role) after validation, spam checks and rate limits.
drop policy if exists "submissions: owner can read" on public.submissions;
create policy "submissions: owner can read" on public.submissions
  for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));

drop policy if exists "submissions: owner can update" on public.submissions;
create policy "submissions: owner can update" on public.submissions
  for update to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));

drop policy if exists "submissions: owner can delete" on public.submissions;
create policy "submissions: owner can delete" on public.submissions
  for delete to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));

revoke all on public.submissions from anon, authenticated;
grant select, delete on public.submissions to authenticated;
grant update (status) on public.submissions to authenticated; -- owners may change the status only
grant select, insert, update, delete on public.submissions to service_role;

-- Prompt 11.2: per-project switch for "email me when a message arrives" (on by default).
alter table public.projects add column if not exists notify_email boolean not null default true;
grant update (notify_email) on public.projects to authenticated;

-- Prompt 11.2: new submissions appear in the Inbox without reload (Supabase Realtime respects the RLS above).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'submissions') then
    alter publication supabase_realtime add table public.submissions;
  end if;
end $$;

notify pgrst, 'reload schema';
