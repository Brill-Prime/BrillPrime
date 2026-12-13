create table if not exists public.kyc_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null check (role in ('merchant', 'driver')),
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'under_review', 'approved', 'rejected')),
  first_name text,
  last_name text,
  date_of_birth date,
  nationality text,
  occupation text,
  address_street text,
  address_city text,
  address_state text,
  address_country text,
  address_postal_code text,
  business_name text,
  business_type text,
  registration_number text,
  tax_id text,
  business_address_street text,
  business_address_city text,
  business_address_state text,
  business_address_country text,
  business_address_postal_code text,
  license_number text,
  license_expiry date,
  vehicle_make text,
  vehicle_model text,
  vehicle_year integer,
  vehicle_plate_number text,
  vehicle_registration_number text,
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists kyc_submissions_one_active_per_user
  on public.kyc_submissions (user_id)
  where status in ('draft', 'submitted', 'under_review', 'rejected');

create index if not exists kyc_submissions_status_idx
  on public.kyc_submissions (status, submitted_at);

drop trigger if exists kyc_submissions_set_updated_at on public.kyc_submissions;
create trigger kyc_submissions_set_updated_at
  before update on public.kyc_submissions
  for each row execute function public.set_updated_at();

create table if not exists public.kyc_documents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.kyc_submissions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_type text not null
    check (document_type in ('identity', 'address', 'business', 'driver_license', 'vehicle_registration')),
  document_number text,
  expiry_date date,
  front_storage_path text not null,
  back_storage_path text,
  front_mime_type text not null,
  back_mime_type text,
  front_file_size bigint not null,
  back_file_size bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists kyc_documents_one_type_per_submission
  on public.kyc_documents (submission_id, document_type);
create index if not exists kyc_documents_user_idx
  on public.kyc_documents (user_id, submission_id);

drop trigger if exists kyc_documents_set_updated_at on public.kyc_documents;
create trigger kyc_documents_set_updated_at
  before update on public.kyc_documents
  for each row execute function public.set_updated_at();

create table if not exists public.kyc_review_log (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.kyc_submissions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  previous_status text not null,
  new_status text not null,
  reason text,
  reviewed_by text,
  created_at timestamptz not null default now()
);

create index if not exists kyc_review_log_submission_idx
  on public.kyc_review_log (submission_id, created_at desc);

alter table public.kyc_submissions enable row level security;
alter table public.kyc_documents enable row level security;
alter table public.kyc_review_log enable row level security;

revoke all on public.kyc_submissions, public.kyc_documents, public.kyc_review_log
  from anon, authenticated;

grant select on public.kyc_submissions to authenticated;
grant insert (
  user_id, role, status,
  first_name, last_name, date_of_birth, nationality, occupation,
  address_street, address_city, address_state, address_country, address_postal_code,
  business_name, business_type, registration_number, tax_id,
  business_address_street, business_address_city, business_address_state,
  business_address_country, business_address_postal_code,
  license_number, license_expiry, vehicle_make, vehicle_model, vehicle_year,
  vehicle_plate_number, vehicle_registration_number
) on public.kyc_submissions to authenticated;
grant update (
  first_name, last_name, date_of_birth, nationality, occupation,
  address_street, address_city, address_state, address_country, address_postal_code,
  business_name, business_type, registration_number, tax_id,
  business_address_street, business_address_city, business_address_state,
  business_address_country, business_address_postal_code,
  license_number, license_expiry, vehicle_make, vehicle_model, vehicle_year,
  vehicle_plate_number, vehicle_registration_number
) on public.kyc_submissions to authenticated;

grant select on public.kyc_documents to authenticated;
grant insert (
  submission_id, user_id, document_type, document_number, expiry_date,
  front_storage_path, back_storage_path, front_mime_type, back_mime_type,
  front_file_size, back_file_size
) on public.kyc_documents to authenticated;
grant update (
  document_number, expiry_date,
  front_storage_path, back_storage_path, front_mime_type, back_mime_type,
  front_file_size, back_file_size
) on public.kyc_documents to authenticated;
grant delete on public.kyc_documents to authenticated;

drop policy if exists kyc_submissions_select_own on public.kyc_submissions;
create policy kyc_submissions_select_own
  on public.kyc_submissions for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists kyc_submissions_insert_own on public.kyc_submissions;
create policy kyc_submissions_insert_own
  on public.kyc_submissions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role in ('merchant', 'driver')
    and status = 'draft'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = kyc_submissions.role
        and p.role in ('merchant', 'driver')
    )
  );

drop policy if exists kyc_submissions_update_draft_rejected on public.kyc_submissions;
create policy kyc_submissions_update_draft_rejected
  on public.kyc_submissions for update to authenticated
  using (
    user_id = (select auth.uid())
    and status in ('draft', 'rejected')
  )
  with check (
    user_id = (select auth.uid())
    and status in ('draft', 'rejected')
  );

drop policy if exists kyc_documents_select_own on public.kyc_documents;
create policy kyc_documents_select_own
  on public.kyc_documents for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.kyc_submissions s
      where s.id = kyc_documents.submission_id
        and s.user_id = (select auth.uid())
    )
  );

drop policy if exists kyc_documents_insert_own_draft on public.kyc_documents;
create policy kyc_documents_insert_own_draft
  on public.kyc_documents for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.kyc_submissions s
      where s.id = submission_id
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  );

drop policy if exists kyc_documents_update_own_draft on public.kyc_documents;
create policy kyc_documents_update_own_draft
  on public.kyc_documents for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.kyc_submissions s
      where s.id = kyc_documents.submission_id
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.kyc_submissions s
      where s.id = submission_id
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  );

drop policy if exists kyc_documents_delete_own_draft on public.kyc_documents;
create policy kyc_documents_delete_own_draft
  on public.kyc_documents for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.kyc_submissions s
      where s.id = kyc_documents.submission_id
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  );

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'kyc-documents',
  'kyc-documents',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists kyc_documents_read_own on storage.objects;
create policy kyc_documents_read_own
  on storage.objects for select to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists kyc_documents_insert_own_draft on storage.objects;
create policy kyc_documents_insert_own_draft
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.kyc_submissions s
      where s.id::text = (storage.foldername(name))[2]
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  );

drop policy if exists kyc_documents_update_own_draft on storage.objects;
create policy kyc_documents_update_own_draft
  on storage.objects for update to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.kyc_submissions s
      where s.id::text = (storage.foldername(name))[2]
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  )
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.kyc_submissions s
      where s.id::text = (storage.foldername(name))[2]
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  );

drop policy if exists kyc_documents_delete_own_draft on storage.objects;
create policy kyc_documents_delete_own_draft
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.kyc_submissions s
      where s.id::text = (storage.foldername(name))[2]
        and s.user_id = (select auth.uid())
        and s.status in ('draft', 'rejected')
    )
  );

create or replace function public.review_kyc_submission(
  p_submission_id uuid,
  p_decision text,
  p_reason text default null
)
returns public.kyc_submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission public.kyc_submissions%rowtype;
  v_new_status text;
  v_previous_status text;
begin
  if p_submission_id is null then
    raise exception 'submission_id is required';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected';
  end if;
  if p_decision = 'rejected' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'rejection reason is required';
  end if;

  select * into v_submission
  from public.kyc_submissions
  where id = p_submission_id
    and status in ('submitted', 'under_review')
  for update;

  if not found then
    raise exception 'submission is not awaiting review';
  end if;

  v_previous_status := v_submission.status;
  v_new_status := p_decision;

  update public.kyc_submissions
  set status = v_new_status,
      rejection_reason = case when p_decision = 'rejected' then btrim(p_reason) else null end,
      reviewed_at = now(),
      reviewed_by = 'service-role-review',
      updated_at = now()
  where id = p_submission_id
  returning * into v_submission;

  update public.profiles
  set verification_status = case
        when p_decision = 'approved' then 'approved'::public.verification_status
        else 'pending'::public.verification_status
      end,
      updated_at = now()
  where id = v_submission.user_id
    and role = v_submission.role;

  insert into public.kyc_review_log (
    submission_id, user_id, previous_status, new_status, reason, reviewed_by
  )
  values (
    p_submission_id,
    v_submission.user_id,
    v_previous_status,
    v_new_status,
    case when p_decision = 'rejected' then btrim(p_reason) else null end,
    'service-role-review'
  );

  if p_decision in ('approved', 'rejected') then
    insert into public.notifications (
      user_id, role, type, title, message, data
    )
    values (
      v_submission.user_id,
      v_submission.role::text,
      'kyc_' || p_decision,
      case when p_decision = 'approved' then 'Verification approved' else 'Verification rejected' end,
      case
        when p_decision = 'approved' then 'Your verification was approved.'
        else 'Your verification was rejected. ' || btrim(p_reason)
      end,
      jsonb_build_object('submission_id', p_submission_id, 'status', v_new_status)
    );
  end if;

  return v_submission;
end;
$$;

revoke all on function public.review_kyc_submission(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.review_kyc_submission(uuid, text, text) to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'kyc_submissions'
    ) then
    alter publication supabase_realtime
      add table public.kyc_submissions (
        id, user_id, status, rejection_reason, submitted_at, reviewed_at, updated_at
      );
  end if;
end
$$;
