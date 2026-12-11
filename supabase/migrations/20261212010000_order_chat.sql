create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  consumer_id uuid not null references public.profiles (id) on delete cascade,
  merchant_id uuid not null references public.profiles (id) on delete cascade,
  driver_id uuid references public.profiles (id) on delete set null,
  last_message text,
  last_message_at timestamptz,
  last_message_sender_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_consumer_updated_idx
  on public.conversations (consumer_id, updated_at desc);
create index if not exists conversations_merchant_updated_idx
  on public.conversations (merchant_id, updated_at desc);
create index if not exists conversations_driver_updated_idx
  on public.conversations (driver_id, updated_at desc)
  where driver_id is not null;

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
before update on public.conversations
for each row execute function public.set_updated_at();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 500),
  message_type text not null default 'text'
    check (message_type in ('text', 'image', 'location', 'system')),
  read boolean not null default false,
  attachments jsonb
    check (
      attachments is null
      or (
        case
          when jsonb_typeof(attachments) = 'array' then jsonb_array_length(attachments) <= 3
          else false
        end
      )
    ),
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);
create index if not exists messages_unread_conversation_idx
  on public.messages (conversation_id, sender_id)
  where not read;

create or replace function public.is_chat_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_conversation_id is not null
    and auth.uid() is not null
    and exists (
      select 1
      from public.conversations c
      where c.id = p_conversation_id
        and auth.uid() in (c.consumer_id, c.merchant_id, c.driver_id)
    )
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (
          (p.role = 'consumer' and p.verification_status = 'not_required')
          or (
            p.role in ('merchant', 'driver')
            and p.verification_status = 'approved'
          )
        )
    );
$$;

revoke all on function public.is_chat_participant(uuid) from public, anon;
grant execute on function public.is_chat_participant(uuid) to authenticated;

create or replace function public.get_chat_participants(p_conversation_ids uuid[])
returns table (
  conversation_id uuid,
  user_id uuid,
  full_name text,
  role text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
    or p_conversation_ids is null
    or cardinality(p_conversation_ids) > 100
  then
    raise exception using errcode = '22023', message = 'INVALID_CHAT_PARTICIPANT_REQUEST';
  end if;

  return query
  select c.id, p.id, p.full_name, p.role::text
  from public.conversations c
  join public.profiles p
    on p.id in (c.consumer_id, c.merchant_id, c.driver_id)
  where c.id = any(p_conversation_ids)
    and auth.uid() in (c.consumer_id, c.merchant_id, c.driver_id)
  order by c.id, p.id;
end;
$$;

revoke all on function public.get_chat_participants(uuid[]) from public, anon;
grant execute on function public.get_chat_participants(uuid[]) to authenticated;

create or replace function public.get_or_create_order_conversation(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  consumer_user_id uuid;
  merchant_user_id uuid;
  assigned_driver_id uuid;
  actor_role text;
  actor_status text;
  conversation_id uuid;
begin
  if actor_id is null or p_order_id is null then
    raise exception using errcode = '22023', message = 'INVALID_CHAT_REQUEST';
  end if;

  select o.user_id, m.user_id, o.driver_id
  into consumer_user_id, merchant_user_id, assigned_driver_id
  from public.orders o
  join public.merchants m on m.id = o.merchant_id
  where o.id = p_order_id;

  if consumer_user_id is null or merchant_user_id is null then
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;

  select p.role::text, p.verification_status::text
  into actor_role, actor_status
  from public.profiles p
  where p.id = actor_id;

  if not (
    (actor_id = consumer_user_id and actor_role = 'consumer' and actor_status = 'not_required')
    or (
      actor_id = merchant_user_id
      and actor_role = 'merchant'
      and actor_status = 'approved'
    )
    or (
      actor_id = assigned_driver_id
      and actor_role = 'driver'
      and actor_status = 'approved'
    )
  ) then
    raise exception using errcode = '42501', message = 'CHAT_ACCESS_DENIED';
  end if;

  insert into public.conversations (
    order_id, consumer_id, merchant_id, driver_id
  )
  values (
    p_order_id, consumer_user_id, merchant_user_id, assigned_driver_id
  )
  on conflict (order_id) do nothing;

  select c.id
  into conversation_id
  from public.conversations c
  where c.order_id = p_order_id;

  if conversation_id is null then
    raise exception using errcode = 'P0001', message = 'CHAT_CREATION_FAILED';
  end if;

  return conversation_id;
end;
$$;

revoke all on function public.get_or_create_order_conversation(uuid) from public, anon;
grant execute on function public.get_or_create_order_conversation(uuid) to authenticated;

create or replace function public.sync_order_chat_driver()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is null then
    raise exception using errcode = '22023', message = 'INVALID_ORDER_CHAT_UPDATE';
  end if;

  if old.driver_id is distinct from new.driver_id then
    update public.conversations
    set driver_id = new.driver_id
    where order_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_order_chat_driver() from public, anon, authenticated;

drop trigger if exists orders_sync_chat_driver on public.orders;
create trigger orders_sync_chat_driver
after update of driver_id on public.orders
for each row execute function public.sync_order_chat_driver();

create or replace function public.handle_chat_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant record;
  order_id uuid;
begin
  if new.id is null or new.conversation_id is null or new.sender_id is null then
    raise exception using errcode = '22023', message = 'INVALID_CHAT_MESSAGE';
  end if;

  select c.order_id
  into order_id
  from public.conversations c
  where c.id = new.conversation_id
    and new.sender_id in (c.consumer_id, c.merchant_id, c.driver_id);

  if order_id is null then
    raise exception using errcode = '42501', message = 'CHAT_ACCESS_DENIED';
  end if;

  update public.conversations
  set last_message = case
        when new.attachments is not null and jsonb_array_length(new.attachments) > 0
          then 'Attachment'
        else new.message
      end,
      last_message_at = new.created_at,
      last_message_sender_id = new.sender_id
  where id = new.conversation_id;

  for participant in
    select p.id, p.role::text as role
    from public.profiles p
    where p.id in (
      select c.consumer_id from public.conversations c where c.id = new.conversation_id
      union
      select c.merchant_id from public.conversations c where c.id = new.conversation_id
      union
      select c.driver_id from public.conversations c where c.id = new.conversation_id
    )
      and p.id <> new.sender_id
      and p.role is not null
  loop
    insert into public.notifications (
      user_id, role, type, title, message, data, read
    )
    values (
      participant.id,
      participant.role,
      'message',
      'New message',
      'You have a new message about an order.',
      jsonb_build_object(
        'conversation_id', new.conversation_id,
        'order_id', order_id,
        'action', '/chat/' || new.conversation_id::text
      ),
      false
    );
  end loop;

  return new;
end;
$$;

revoke all on function public.handle_chat_message_insert() from public, anon, authenticated;

drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert
after insert on public.messages
for each row execute function public.handle_chat_message_insert();

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.conversations, public.messages from public, anon, authenticated;
grant select on public.conversations, public.messages to authenticated;
grant insert (conversation_id, sender_id, message, message_type, attachments)
  on public.messages to authenticated;
grant update (read) on public.messages to authenticated;

drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant
on public.conversations for select to authenticated
using (public.is_chat_participant(id));

drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant
on public.messages for select to authenticated
using (public.is_chat_participant(conversation_id));

drop policy if exists messages_insert_participant on public.messages;
create policy messages_insert_participant
on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.is_chat_participant(conversation_id)
);

drop policy if exists messages_update_read_participant on public.messages;
create policy messages_update_read_participant
on public.messages for update to authenticated
using (
  sender_id <> (select auth.uid())
  and public.is_chat_participant(conversation_id)
)
with check (
  sender_id <> (select auth.uid())
  and read = true
  and public.is_chat_participant(conversation_id)
);

drop policy if exists chat_attachments_read_participant on storage.objects;
create policy chat_attachments_read_participant
on storage.objects for select to authenticated
using (
  bucket_id = 'attachments'
  and (storage.foldername(name))[1] = 'chat-attachments'
  and public.is_chat_participant(
    case
      when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (storage.foldername(name))[2]::uuid
      else null
    end
  )
);

drop policy if exists chat_attachments_insert_participant on storage.objects;
create policy chat_attachments_insert_participant
on storage.objects for insert to authenticated
with check (
  bucket_id = 'attachments'
  and (storage.foldername(name))[1] = 'chat-attachments'
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and public.is_chat_participant(
    case
      when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (storage.foldername(name))[2]::uuid
      else null
    end
  )
);

drop policy if exists chat_attachments_delete_participant on storage.objects;
create policy chat_attachments_delete_participant
on storage.objects for delete to authenticated
using (
  bucket_id = 'attachments'
  and (storage.foldername(name))[1] = 'chat-attachments'
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and public.is_chat_participant(
    case
      when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (storage.foldername(name))[2]::uuid
      else null
    end
  )
);

drop policy if exists chat_typing_receive_participant on realtime.messages;
create policy chat_typing_receive_participant
on realtime.messages for select to authenticated
using (
  split_part(realtime.topic(), ':', 1) = 'typing'
  and public.is_chat_participant(
    case
      when split_part(realtime.topic(), ':', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then split_part(realtime.topic(), ':', 2)::uuid
      else null
    end
  )
);

drop policy if exists chat_typing_send_participant on realtime.messages;
create policy chat_typing_send_participant
on realtime.messages for insert to authenticated
with check (
  split_part(realtime.topic(), ':', 1) = 'typing'
  and public.is_chat_participant(
    case
      when split_part(realtime.topic(), ':', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then split_part(realtime.topic(), ':', 2)::uuid
      else null
    end
  )
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'conversations'
    ) then
      alter publication supabase_realtime add table public.conversations;
    end if;
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
    end if;
  end if;
end
$$;
