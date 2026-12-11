alter table public.profiles
  add column if not exists date_of_birth date,
  add column if not exists gender text,
  add column if not exists avatar_path text,
  add column if not exists social_links jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_gender_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_gender_check
      check (gender is null or gender in ('male', 'female', 'other', 'prefer_not_to_say'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_social_links_object_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_social_links_object_check
      check (jsonb_typeof(social_links) = 'object');
  end if;
end
$$;

grant update (date_of_birth, gender, avatar_path, social_links)
  on public.profiles to authenticated;

alter table public.merchants
  add column if not exists operating_hours jsonb;

drop policy if exists profile_owner_update_merchant on public.merchants;
create policy profile_owner_update_merchant
  on public.merchants
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant update (name, business_type, phone, address, operating_hours)
  on public.merchants to authenticated;

create table if not exists public.saved_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  address text not null check (char_length(btrim(address)) between 1 and 500),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists saved_addresses_user_created_idx
  on public.saved_addresses (user_id, created_at);
create unique index if not exists saved_addresses_one_default_per_user_idx
  on public.saved_addresses (user_id)
  where is_default;

drop trigger if exists saved_addresses_set_updated_at on public.saved_addresses;
create trigger saved_addresses_set_updated_at
  before update on public.saved_addresses
  for each row execute function public.set_updated_at();

alter table public.saved_addresses enable row level security;
grant select, delete on public.saved_addresses to authenticated;
grant insert (user_id, label, address, is_default)
  on public.saved_addresses to authenticated;
grant update (label, address, is_default)
  on public.saved_addresses to authenticated;

drop policy if exists saved_addresses_select_own on public.saved_addresses;
create policy saved_addresses_select_own
  on public.saved_addresses for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists saved_addresses_insert_own on public.saved_addresses;
create policy saved_addresses_insert_own
  on public.saved_addresses for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists saved_addresses_update_own on public.saved_addresses;
create policy saved_addresses_update_own
  on public.saved_addresses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists saved_addresses_delete_own on public.saved_addresses;
create policy saved_addresses_delete_own
  on public.saved_addresses for delete to authenticated
  using (user_id = (select auth.uid()));

create table if not exists public.profile_privacy_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data_collection boolean not null default true,
  analytics boolean not null default true,
  marketing_emails boolean not null default false,
  location_tracking boolean not null default true,
  profile_visibility boolean not null default true,
  activity_status boolean not null default true,
  order_history boolean not null default true,
  share_with_partners boolean not null default false,
  notifications boolean not null default true,
  location_services boolean not null default true,
  email_updates boolean not null default false,
  promotional_offers boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists profile_privacy_settings_set_updated_at
  on public.profile_privacy_settings;
create trigger profile_privacy_settings_set_updated_at
  before update on public.profile_privacy_settings
  for each row execute function public.set_updated_at();

alter table public.profile_privacy_settings enable row level security;
grant select on public.profile_privacy_settings to authenticated;
grant insert (
  user_id,
  data_collection,
  analytics,
  marketing_emails,
  location_tracking,
  profile_visibility,
  activity_status,
  order_history,
  share_with_partners,
  notifications,
  location_services,
  email_updates,
  promotional_offers
) on public.profile_privacy_settings to authenticated;
grant update (
  user_id,
  data_collection,
  analytics,
  marketing_emails,
  location_tracking,
  profile_visibility,
  activity_status,
  order_history,
  share_with_partners,
  notifications,
  location_services,
  email_updates,
  promotional_offers
) on public.profile_privacy_settings to authenticated;

drop policy if exists profile_privacy_settings_select_own
  on public.profile_privacy_settings;
create policy profile_privacy_settings_select_own
  on public.profile_privacy_settings for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists profile_privacy_settings_insert_own
  on public.profile_privacy_settings;
create policy profile_privacy_settings_insert_own
  on public.profile_privacy_settings for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists profile_privacy_settings_update_own
  on public.profile_privacy_settings;
create policy profile_privacy_settings_update_own
  on public.profile_privacy_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.data_export_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'rejected')),
  requested_at timestamptz not null default now()
);

create table if not exists public.data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'rejected')),
  requested_at timestamptz not null default now()
);

alter table public.data_export_requests enable row level security;
alter table public.data_deletion_requests enable row level security;
grant insert (user_id) on public.data_export_requests, public.data_deletion_requests
  to authenticated;

drop policy if exists data_export_requests_insert_own on public.data_export_requests;
create policy data_export_requests_insert_own
  on public.data_export_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists data_deletion_requests_insert_own on public.data_deletion_requests;
create policy data_deletion_requests_insert_own
  on public.data_deletion_requests for insert to authenticated
  with check (user_id = (select auth.uid()));

create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('CARD', 'BANK_TRANSFER')),
  brand text,
  last4 text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists payment_methods_user_created_idx
  on public.payment_methods (user_id, created_at);
create unique index if not exists payment_methods_one_default_per_user_idx
  on public.payment_methods (user_id)
  where is_default;

alter table public.payment_methods enable row level security;
grant select, delete on public.payment_methods to authenticated;
grant update (is_default) on public.payment_methods to authenticated;

drop policy if exists payment_methods_select_own on public.payment_methods;
create policy payment_methods_select_own
  on public.payment_methods for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists payment_methods_update_own on public.payment_methods;
create policy payment_methods_update_own
  on public.payment_methods for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists payment_methods_delete_own on public.payment_methods;
create policy payment_methods_delete_own
  on public.payment_methods for delete to authenticated
  using (user_id = (select auth.uid()));

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists profile_avatars_read_own on storage.objects;
create policy profile_avatars_read_own
  on storage.objects for select to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists profile_avatars_insert_own on storage.objects;
create policy profile_avatars_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists profile_avatars_update_own on storage.objects;
create policy profile_avatars_update_own
  on storage.objects for update to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists profile_avatars_delete_own on storage.objects;
create policy profile_avatars_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'profiles'
    ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end
$$;
