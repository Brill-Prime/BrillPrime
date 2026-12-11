create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  push_notifications boolean not null default true,
  email_notifications boolean not null default true,
  sms_notifications boolean not null default false,
  location_tracking boolean not null default true,
  auto_accept_orders boolean not null default false,
  sound_alerts boolean not null default true,
  vibration boolean not null default true,
  dark_mode boolean not null default false,
  notification_categories jsonb not null default '{"orders":true,"promotions":false,"messages":true,"updates":true}'::jsonb,
  quiet_hours jsonb not null default '{"enabled":false,"start":"22:00","end":"08:00"}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.user_settings (user_id)
select p.id
from public.profiles p
left join public.user_settings us on us.user_id = p.id
where us.user_id is null
on conflict (user_id) do nothing;

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
before update on public.user_settings
for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
grant select on public.user_settings to authenticated;
grant insert (
  user_id,
  push_notifications,
  email_notifications,
  sms_notifications,
  location_tracking,
  auto_accept_orders,
  sound_alerts,
  vibration,
  dark_mode,
  notification_categories,
  quiet_hours
) on public.user_settings to authenticated;
grant update (
  push_notifications,
  email_notifications,
  sms_notifications,
  location_tracking,
  auto_accept_orders,
  sound_alerts,
  vibration,
  dark_mode,
  notification_categories,
  quiet_hours
) on public.user_settings to authenticated;

drop policy if exists user_settings_select_own on public.user_settings;
create policy user_settings_select_own
  on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_settings_insert_own on public.user_settings;
create policy user_settings_insert_own
  on public.user_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists user_settings_update_own on public.user_settings;
create policy user_settings_update_own
  on public.user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.create_user_settings_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_user_settings_for_auth_user()
  from public, anon, authenticated;

drop trigger if exists on_auth_user_create_settings on auth.users;
create trigger on_auth_user_create_settings
after insert on auth.users
for each row execute function public.create_user_settings_for_auth_user();

create table if not exists public.favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type text not null check (char_length(btrim(item_type)) between 1 and 50),
  item_id text not null check (char_length(btrim(item_id)) between 1 and 200),
  created_at timestamptz not null default now(),
  constraint favourites_unique_user_item unique (user_id, item_type, item_id)
);

create index if not exists favourites_user_created_idx
  on public.favourites (user_id, created_at desc);

alter table public.favourites enable row level security;
revoke all on public.favourites from anon, authenticated;
grant select on public.favourites to authenticated;
grant insert (user_id, item_type, item_id) on public.favourites to authenticated;
grant delete on public.favourites to authenticated;

drop policy if exists favourites_select_own on public.favourites;
create policy favourites_select_own
  on public.favourites for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists favourites_insert_own on public.favourites;
create policy favourites_insert_own
  on public.favourites for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists favourites_delete_own on public.favourites;
create policy favourites_delete_own
  on public.favourites for delete to authenticated
  using (user_id = (select auth.uid()));

alter table public.notifications enable row level security;
revoke insert on public.notifications from authenticated;
revoke update on public.notifications from authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

drop policy if exists notifications_update_read_own on public.notifications;
create policy notifications_update_read_own
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create table if not exists public.scheduled_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  scheduled_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'cancelled')),
  type text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists scheduled_notifications_user_time_idx
  on public.scheduled_notifications (user_id, scheduled_at);

alter table public.scheduled_notifications enable row level security;
revoke all on public.scheduled_notifications from anon, authenticated;
grant select, update (status) on public.scheduled_notifications to authenticated;

drop policy if exists scheduled_notifications_select_own on public.scheduled_notifications;
create policy scheduled_notifications_select_own
  on public.scheduled_notifications for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists scheduled_notifications_update_own on public.scheduled_notifications;
create policy scheduled_notifications_update_own
  on public.scheduled_notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'user_settings'
    ) then
    alter publication supabase_realtime add table public.user_settings;
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'favourites'
    ) then
    alter publication supabase_realtime add table public.favourites;
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
    alter publication supabase_realtime add table public.notifications;
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'scheduled_notifications'
    ) then
    alter publication supabase_realtime add table public.scheduled_notifications;
  end if;
end
$$;
