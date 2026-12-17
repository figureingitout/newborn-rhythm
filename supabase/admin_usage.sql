-- Usage reporting for the app owner (0.9.37).
-- app_events: one row per screen view, tap, log action, session start or error, sent by lib/analytics.ts.
-- Anyone signed in can add their own rows. Nobody can read them directly; only admin_usage() returns totals, and only to admins.

create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id text not null,
  name text not null check (char_length(name) <= 40),
  target text check (char_length(target) <= 80),
  screen text check (char_length(screen) <= 60),
  value numeric,
  props jsonb,
  app_version text check (char_length(app_version) <= 20),
  platform text check (char_length(platform) <= 20),
  client_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists app_events_created_idx on public.app_events (created_at);
create index if not exists app_events_user_idx on public.app_events (user_id, created_at);
alter table public.app_events enable row level security;
drop policy if exists "add own events" on public.app_events;
create policy "add own events" on public.app_events for insert to authenticated with check (user_id = (select auth.uid()));

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
-- No policies: the table is read only through the functions below.

insert into public.app_admins (user_id) values ('52278ee2-7774-48f7-8147-80b20b381bd3') on conflict do nothing;

create or replace function public.is_app_admin()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.app_admins a where a.user_id = auth.uid());
$$;

-- usage_report() builds the numbers. Only the database owner can call it directly
-- (that is how Claude reads it to suggest changes: select public.usage_report(30);).
-- The app calls admin_usage(), which checks the admin list first.
create or replace function public.usage_report(days int default 30, include_admins boolean default false)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  out jsonb;
begin
  with ev as (
    select e.* from public.app_events e
    where e.created_at >= since
      and (include_admins or not exists (select 1 from public.app_admins a where a.user_id = e.user_id))
  ),
  sess as (
    select session_id, user_id, min(coalesce(client_at, created_at)) as s, max(coalesce(client_at, created_at)) as e
    from ev group by session_id, user_id
  )
  select jsonb_build_object(
    'since', since,
    'totals', jsonb_build_object(
      'accounts', (select count(*) from auth.users),
      'families', (select count(*) from public.families),
      'new_accounts', (select count(*) from auth.users u where u.created_at >= since),
      'active_users', (select count(distinct user_id) from ev),
      'active_today', (select count(distinct user_id) from ev where created_at >= now() - interval '1 day'),
      'active_week', (select count(distinct user_id) from ev where created_at >= now() - interval '7 days'),
      'sessions', (select count(*) from sess),
      'avg_session_sec', (select coalesce(round(avg(extract(epoch from (e - s)))), 0) from sess),
      'taps', (select count(*) from ev where name = 'tap'),
      'events', (select count(*) from ev),
      'errors', (select count(*) from ev where name = 'error'),
      'feedback', (select count(*) from public.feedback f where f.created_at >= since)
    ),
    'daily', coalesce((select jsonb_agg(d order by d->>'day') from (
      select jsonb_build_object('day', created_at::date, 'users', count(distinct user_id), 'sessions', count(distinct session_id), 'taps', count(*) filter (where name = 'tap')) d
      from ev group by created_at::date) x), '[]'),
    'screens', coalesce((select jsonb_agg(x order by (x->>'views')::int desc) from (
      select jsonb_build_object('screen', target, 'views', count(*), 'users', count(distinct user_id), 'seconds', coalesce(round(sum(value) / 1000), 0)) x
      from ev where name = 'screen' group by target) y), '[]'),
    'actions', coalesce((select jsonb_agg(x order by (x->>'count')::int desc) from (
      select jsonb_build_object('name', name, 'target', target, 'screen', screen, 'count', count(*), 'users', count(distinct user_id), 'last', max(created_at)) x
      from ev where name not in ('screen', 'session', 'error') group by name, target, screen) y), '[]'),
    'hours', coalesce((select jsonb_agg(x order by (x->>'hour')::int) from (
      select jsonb_build_object('hour', (props->>'hour')::int, 'count', count(*)) x
      from ev where props ? 'hour' and (props->>'hour') ~ '^\d{1,2}$' group by (props->>'hour')::int) y), '[]'),
    'versions', coalesce((select jsonb_agg(x order by x->>'last' desc) from (
      select jsonb_build_object('version', app_version, 'users', count(distinct user_id), 'last', max(created_at)) x
      from ev group by app_version) y), '[]'),
    'errors', coalesce((select jsonb_agg(x order by (x->>'count')::int desc) from (
      select jsonb_build_object('message', target, 'screen', screen, 'count', count(*), 'users', count(distinct user_id), 'last', max(created_at)) x
      from ev where name = 'error' group by target, screen limit 30) y), '[]'),
    'people', coalesce((select jsonb_agg(x order by x->>'last' desc nulls last) from (
      select jsonb_build_object(
        'name', coalesce((select fm.display_name from public.family_members fm where fm.user_id = u.id limit 1), 'No name'),
        'joined', u.created_at,
        'last', (select max(created_at) from ev where ev.user_id = u.id),
        'sessions', (select count(*) from sess where sess.user_id = u.id),
        'taps', (select count(*) from ev where ev.user_id = u.id and ev.name = 'tap'),
        'version', (select ev.app_version from ev where ev.user_id = u.id order by ev.created_at desc limit 1)) x
      from auth.users u
      where include_admins or not exists (select 1 from public.app_admins a where a.user_id = u.id)) y), '[]'),
    'logged', jsonb_build_object(
      'feedings', (select count(*) from public.feedings f where f.created_at >= since),
      'diapers', (select count(*) from public.diapers f where f.created_at >= since),
      'sleeps', (select count(*) from public.sleeps f where f.created_at >= since),
      'pumpings', (select count(*) from public.pumpings f where f.created_at >= since),
      'visits', (select count(*) from public.doctor_visits f where f.created_at >= since),
      'measurements', (select count(*) from public.baby_measurements f where f.created_at >= since),
      'schedule', (select count(*) from public.schedule_items f where f.created_at >= since),
      'inventory', (select count(*) from public.inventory_items f where f.created_at >= since)
    )
  ) into out;
  return out;
end $$;

revoke all on function public.usage_report(int, boolean) from public, anon, authenticated;

create or replace function public.admin_usage(days int default 30, include_admins boolean default false)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_app_admin() then raise exception 'not allowed'; end if;
  return public.usage_report(days, include_admins);
end $$;

revoke all on function public.admin_usage(int, boolean) from public, anon;
grant execute on function public.admin_usage(int, boolean) to authenticated;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;
