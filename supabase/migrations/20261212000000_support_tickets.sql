create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  category text not null check (
    category in (
      'wrong_item',
      'missing_items',
      'late_delivery',
      'poor_quality',
      'damaged_package',
      'driver_behavior',
      'payment_issue',
      'other'
    )
  ),
  description text not null check (char_length(btrim(description)) between 10 and 500),
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'resolved', 'closed')),
  attachments jsonb not null default '[]'::jsonb
    check (
      case
        when jsonb_typeof(attachments) = 'array' then jsonb_array_length(attachments) <= 5
        else false
      end
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_tickets_user_created_idx
  on public.support_tickets (user_id, created_at desc);
create index if not exists support_tickets_order_id_idx
  on public.support_tickets (order_id)
  where order_id is not null;

drop trigger if exists support_tickets_set_updated_at on public.support_tickets;
create trigger support_tickets_set_updated_at
before update on public.support_tickets
for each row execute function public.set_updated_at();

alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from public, anon, authenticated;
grant select on public.support_tickets to authenticated;
grant insert (user_id, order_id, category, description, attachments)
  on public.support_tickets to authenticated;

drop policy if exists support_tickets_select_own on public.support_tickets;
create policy support_tickets_select_own
on public.support_tickets for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists support_tickets_insert_own on public.support_tickets;
create policy support_tickets_insert_own
on public.support_tickets for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (
        (p.role = 'consumer' and p.verification_status = 'not_required')
        or (
          p.role in ('merchant', 'driver')
          and p.verification_status = 'approved'
        )
      )
  )
  and (
    order_id is null
    or exists (
      select 1
      from public.orders o
      where o.id = support_tickets.order_id
        and (
          o.user_id = (select auth.uid())
          or o.driver_id = (select auth.uid())
          or exists (
            select 1
            from public.merchants m
            where m.id = o.merchant_id
              and m.user_id = (select auth.uid())
          )
        )
    )
  )
);

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'attachments',
  'attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists support_ticket_attachments_read_own on storage.objects;
create policy support_ticket_attachments_read_own
on storage.objects for select to authenticated
using (
  bucket_id = 'attachments'
  and (storage.foldername(name))[1] = 'support-ticket-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

drop policy if exists support_ticket_attachments_insert_own on storage.objects;
create policy support_ticket_attachments_insert_own
on storage.objects for insert to authenticated
with check (
  bucket_id = 'attachments'
  and (storage.foldername(name))[1] = 'support-ticket-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

drop policy if exists support_ticket_attachments_delete_own on storage.objects;
create policy support_ticket_attachments_delete_own
on storage.objects for delete to authenticated
using (
  bucket_id = 'attachments'
  and (storage.foldername(name))[1] = 'support-ticket-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'support_tickets'
    ) then
    alter publication supabase_realtime add table public.support_tickets;
  end if;
end
$$;
