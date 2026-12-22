-- 0006_page_views: privacy-friendly visitor stats for published sites (Prompt 12.2). Safe to run more than once.
-- (The build doc calls this 0004_page_views.)
--
-- What is stored: per site and per day, the number of page views, the number of unique visitors and a count per
-- referrer domain. No cookies, no IP addresses, no user agents. "Unique" is decided with a salted hash of
-- IP + user agent whose salt changes every day; those hashes live in page_view_visitors only for the current day
-- and are deleted by the server once the day is over, so nobody can follow a visitor from one day to the next.

create table if not exists public.page_views (
  project_id uuid not null references public.projects (id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views >= 0),
  unique_visitors integer not null default 0 check (unique_visitors >= 0),
  -- { "google.com": 12, "direct": 30, ... } (at most 50 keys, enforced by record_page_view)
  referrers jsonb not null default '{}'::jsonb,
  primary key (project_id, day)
);

-- Today's daily-salted visitor hashes, only to count unique visitors. Server-only (no grants to API roles).
create table if not exists public.page_view_visitors (
  project_id uuid not null references public.projects (id) on delete cascade,
  day date not null,
  visitor_hash text not null check (char_length(visitor_hash) = 64),
  primary key (project_id, day, visitor_hash)
);

alter table public.page_views enable row level security;
alter table public.page_view_visitors enable row level security;

-- Owners can read the stats of their own projects. Nobody writes directly: the public beacon API (service role)
-- calls record_page_view after validation, bot filtering and rate limiting.
drop policy if exists "page_views: owner can read" on public.page_views;
create policy "page_views: owner can read" on public.page_views
  for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));

revoke all on public.page_views from anon, authenticated;
revoke all on public.page_view_visitors from anon, authenticated;
grant select on public.page_views to authenticated;
grant select, insert, update, delete on public.page_views to service_role;
grant select, insert, update, delete on public.page_view_visitors to service_role;

-- One view, counted atomically (concurrent beacons cannot lose counts).
create or replace function public.record_page_view(p_project uuid, p_day date, p_visitor text, p_referrer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_new boolean;
  ref text := left(coalesce(nullif(p_referrer, ''), 'direct'), 100);
begin
  insert into public.page_view_visitors (project_id, day, visitor_hash)
  values (p_project, p_day, p_visitor)
  on conflict do nothing;
  is_new := found;

  insert into public.page_views as pv (project_id, day, views, unique_visitors, referrers)
  values (p_project, p_day, 1, case when is_new then 1 else 0 end, jsonb_build_object(ref, 1))
  on conflict (project_id, day) do update set
    views = pv.views + 1,
    unique_visitors = pv.unique_visitors + case when is_new then 1 else 0 end,
    referrers = case
      when pv.referrers ? ref or (select count(*) from jsonb_object_keys(pv.referrers)) < 50
        then jsonb_set(pv.referrers, array[ref], to_jsonb(coalesce((pv.referrers ->> ref)::int, 0) + 1))
      else jsonb_set(pv.referrers, array['other'], to_jsonb(coalesce((pv.referrers ->> 'other')::int, 0) + 1))
    end;
end;
$$;

-- Only the server (service role) may call it.
revoke all on function public.record_page_view(uuid, date, text, text) from public, anon, authenticated;
grant execute on function public.record_page_view(uuid, date, text, text) to service_role;

notify pgrst, 'reload schema';
