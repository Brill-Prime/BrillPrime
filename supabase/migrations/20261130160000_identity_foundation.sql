-- BrillPrime identity foundation.
-- Firebase Authentication is the identity authority. Firebase UIDs are TEXT, not UUIDs.
-- A user's role is granted only by trusted backend code; the client may request a role.

create table if not exists public.profiles (
  firebase_uid text primary key,
  display_name text,
  phone_e164 text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_firebase_uid_not_blank check (length(trim(firebase_uid)) > 0)
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text not null references public.profiles(firebase_uid) on delete cascade,
  role text not null check (role in ('consumer', 'merchant', 'driver', 'admin')),
  status text not null default 'active' check (status in ('pending', 'active', 'suspended', 'revoked')),
  assigned_at timestamptz not null default now(),
  assigned_by text,
  unique (firebase_uid, role)
);

create table if not exists public.role_requests (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text not null references public.profiles(firebase_uid) on delete cascade,
  requested_role text not null check (requested_role in ('consumer', 'merchant', 'driver')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  unique (firebase_uid, requested_role, status)
);

create index if not exists user_roles_firebase_uid_idx on public.user_roles(firebase_uid);
create index if not exists role_requests_firebase_uid_idx on public.role_requests(firebase_uid);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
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

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_requests enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.user_roles from anon, authenticated;
revoke all on public.role_requests from anon, authenticated;

grant select, insert on public.profiles to authenticated;
grant update (display_name, phone_e164, avatar_url) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert on public.role_requests to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles for insert to authenticated
with check (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles for update to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'))
with check (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own"
on public.user_roles for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "role_requests_select_own" on public.role_requests;
create policy "role_requests_select_own"
on public.role_requests for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "role_requests_insert_own_pending" on public.role_requests;
create policy "role_requests_insert_own_pending"
on public.role_requests for insert to authenticated
with check (
  firebase_uid = (select auth.jwt()->>'sub')
  and status = 'pending'
  and reviewed_at is null
  and reviewed_by is null
);

-- No client UPDATE/DELETE/INSERT policy exists for user_roles.
-- Role approvals and user_roles writes must be performed by trusted backend code.
