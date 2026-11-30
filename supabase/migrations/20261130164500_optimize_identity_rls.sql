alter function public.set_updated_at() set search_path = '';

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles for select to authenticated
using (firebase_uid = ((select auth.jwt()) ->> 'sub'));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles for insert to authenticated
with check (firebase_uid = ((select auth.jwt()) ->> 'sub'));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles for update to authenticated
using (firebase_uid = ((select auth.jwt()) ->> 'sub'))
with check (firebase_uid = ((select auth.jwt()) ->> 'sub'));

drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own"
on public.user_roles for select to authenticated
using (firebase_uid = ((select auth.jwt()) ->> 'sub'));

drop policy if exists "role_requests_select_own" on public.role_requests;
create policy "role_requests_select_own"
on public.role_requests for select to authenticated
using (firebase_uid = ((select auth.jwt()) ->> 'sub'));

drop policy if exists "role_requests_insert_own_pending" on public.role_requests;
create policy "role_requests_insert_own_pending"
on public.role_requests for insert to authenticated
with check (
  firebase_uid = ((select auth.jwt()) ->> 'sub')
  and status = 'pending'
  and reviewed_at is null
  and reviewed_by is null
);