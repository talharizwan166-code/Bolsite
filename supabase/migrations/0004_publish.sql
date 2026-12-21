-- 0004_publish: the published snapshot of a project (Week 10). Safe to run more than once.
-- Editing changes `site`; the public page /s/<slug> shows `published_site`, which changes only when the
-- owner presses Publish / Update live site.

alter table public.projects add column if not exists published_site jsonb
  check (published_site is null or octet_length(published_site::text) <= 1000000);
alter table public.projects add column if not exists published_at timestamptz;

-- A published project must have a slug and a snapshot.
alter table public.projects drop constraint if exists projects_published_complete;
alter table public.projects add constraint projects_published_complete
  check (not published or (slug is not null and published_site is not null and published_at is not null));

-- Public pages look up published sites by slug (the unique index on slug already covers this);
-- no grants change: anonymous visitors still have NO access to projects. Public pages read through
-- BolSite's server (service role, published rows only), see lib/server/published-site.ts.

notify pgrst, 'reload schema';
