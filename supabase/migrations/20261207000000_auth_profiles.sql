drop table if exists public.role_requests cascade;
drop table if exists public.user_roles cascade;
drop table if exists public.profiles cascade;

do $$
begin
  create type public.app_role as enum ('consumer', 'merchant', 'driver');
exception
  when duplicate_object then null;
end
$$;

do $$
begin
  create type public.verification_status as enum ('not_required', 'pending', 'approved');
exception
  when duplicate_object then null;
end
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  role public.app_role,
  verification_status public.verification_status,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_verification_status_check check (
    (role is null and verification_status is null)
    or (role = 'consumer' and verification_status = 'not_required')
    or (
      role in ('merchant', 'driver')
      and verification_status in ('pending', 'approved')
    )
  )
);

alter table public.profiles
  add column if not exists full_name text,
  add column if not exists phone text,
  add column if not exists role public.app_role,
  add column if not exists verification_status public.verification_status,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_role_verification_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_role_verification_status_check check (
        (role is null and verification_status is null)
        or (role = 'consumer' and verification_status = 'not_required')
        or (
          role in ('merchant', 'driver')
          and verification_status in ('pending', 'approved')
        )
      );
  end if;
end
$$;

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_verification_status_idx
  on public.profiles (verification_status);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant usage on type public.app_role to authenticated;
grant usage on type public.verification_status to authenticated;
