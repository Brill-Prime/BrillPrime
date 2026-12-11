create table if not exists public.order_checkouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  idempotency_key text not null,
  request_fingerprint text not null,
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  service_fee numeric(12, 2) not null default 0 check (service_fee >= 0),
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  created_at timestamptz not null default now(),
  constraint order_checkouts_user_idempotency_key_key unique (user_id, idempotency_key),
  constraint order_checkouts_idempotency_key_check
    check (idempotency_key ~ '^[A-Za-z0-9._:-]{16,128}$')
);

alter table public.orders
  add column if not exists checkout_id uuid references public.order_checkouts (id) on delete set null,
  add column if not exists subtotal numeric(12, 2) not null default 0,
  add column if not exists service_fee numeric(12, 2) not null default 0,
  add column if not exists payment_method text not null default 'cash_on_delivery',
  add column if not exists payment_status text not null default 'due',
  add column if not exists notes text,
  add column if not exists cancellation_reason text,
  add column if not exists recipient_name text,
  add column if not exists recipient_phone text,
  add column if not exists customer_name_snapshot text,
  add column if not exists customer_phone_snapshot text,
  add column if not exists merchant_name_snapshot text,
  add column if not exists merchant_phone_snapshot text,
  add column if not exists merchant_address_snapshot text,
  add column if not exists merchant_latitude_snapshot double precision,
  add column if not exists merchant_longitude_snapshot double precision,
  add column if not exists driver_name_snapshot text,
  add column if not exists driver_phone_snapshot text;

update public.orders
set subtotal = greatest(total_amount - delivery_fee, 0)
where subtotal = 0 and total_amount > delivery_fee;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_subtotal_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_subtotal_check check (subtotal >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_service_fee_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_service_fee_check check (service_fee >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_payment_method_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_payment_method_check
      check (payment_method = 'cash_on_delivery');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_payment_status_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_payment_status_check
      check (payment_status in ('due', 'paid', 'refunded'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_merchant_snapshot_latitude_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_merchant_snapshot_latitude_check
      check (merchant_latitude_snapshot is null or merchant_latitude_snapshot between -90 and 90);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_merchant_snapshot_longitude_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_merchant_snapshot_longitude_check
      check (merchant_longitude_snapshot is null or merchant_longitude_snapshot between -180 and 180);
  end if;
end
$$;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  category text,
  unit text not null,
  image_url text,
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  total_price numeric(12, 2) not null check (total_price >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  actor_user_id uuid references public.profiles (id) on delete set null,
  previous_status text,
  new_status text not null
    check (new_status in ('pending', 'accepted', 'preparing', 'ready', 'in_transit', 'delivered', 'cancelled', 'rejected')),
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists order_checkouts_user_created_idx
  on public.order_checkouts (user_id, created_at desc);
create index if not exists order_items_order_id_idx
  on public.order_items (order_id);
create index if not exists orders_checkout_id_idx
  on public.orders (checkout_id) where checkout_id is not null;
create index if not exists order_status_history_order_created_idx
  on public.order_status_history (order_id, created_at);

drop trigger if exists products_refresh_cart_items on public.products;
create trigger products_refresh_cart_items
after update of name, category, unit, price, image_url, merchant_id, is_available, stock_quantity
on public.products
for each row
when (
  old.name is distinct from new.name
  or old.category is distinct from new.category
  or old.unit is distinct from new.unit
  or old.price is distinct from new.price
  or old.image_url is distinct from new.image_url
  or old.merchant_id is distinct from new.merchant_id
  or old.is_available is distinct from new.is_available
  or old.stock_quantity is distinct from new.stock_quantity
)
execute function public.cart_refresh_items_for_product();

create or replace function public.record_order_status_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
begin
  if new.id is null
    or new.status not in ('pending', 'accepted', 'preparing', 'ready', 'in_transit', 'delivered', 'cancelled', 'rejected')
  then
    raise exception using errcode = 'P0001', message = 'INVALID_ORDER_STATUS';
  end if;

  actor_id := nullif(current_setting('app.order_actor_id', true), '')::uuid;

  if tg_op = 'INSERT' then
    insert into public.order_status_history (
      order_id, actor_user_id, previous_status, new_status, reason
    )
    values (
      new.id, actor_id, null, new.status, null
    );
  elsif old.status is distinct from new.status then
    insert into public.order_status_history (
      order_id, actor_user_id, previous_status, new_status, reason
    )
    values (
      new.id,
      actor_id,
      old.status,
      new.status,
      case when new.status = 'cancelled' then new.cancellation_reason else null end
    );
  end if;

  return new;
end;
$$;

drop trigger if exists orders_record_status_history on public.orders;
create trigger orders_record_status_history
after insert or update of status on public.orders
for each row execute function public.record_order_status_history();

create or replace function public.create_orders_from_cart(
  p_user_id uuid,
  p_idempotency_key text,
  p_delivery_address text,
  p_notes text default null,
  p_recipient_name text default null,
  p_recipient_phone text default null,
  p_require_single_item boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_role text;
  profile_status text;
  cart_count integer;
  cart_subtotal numeric(12, 2);
  merchant_total record;
  checkout_id uuid;
  existing_fingerprint text;
  request_fingerprint text;
  order_id uuid;
  primary_order_id uuid;
  delivery_allocated numeric(12, 2) := 0;
  service_allocated numeric(12, 2) := 0;
  delivery_allocation numeric(12, 2);
  service_allocation numeric(12, 2);
  delivery_residual numeric(12, 2);
  service_residual numeric(12, 2);
  inserted_checkout boolean;
  result jsonb;
begin
  if p_user_id is null
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]{16,128}$'
    or p_delivery_address is null
    or length(btrim(p_delivery_address)) not between 1 and 500
    or coalesce(length(p_notes), 0) > 1000
    or coalesce(length(p_recipient_name), 0) > 200
    or coalesce(length(p_recipient_phone), 0) > 40
    or ((nullif(btrim(p_recipient_name), '') is null) <> (nullif(btrim(p_recipient_phone), '') is null))
  then
    raise exception using errcode = 'P0001', message = 'INVALID_CHECKOUT_INPUT';
  end if;

  select p.role::text, p.verification_status::text
  into profile_role, profile_status
  from public.profiles as p
  where p.id = p_user_id
  for share;

  if profile_role is distinct from 'consumer'
    or profile_status is distinct from 'not_required'
  then
    raise exception using errcode = 'P0001', message = 'CONSUMER_ACCESS_REQUIRED';
  end if;

  request_fingerprint := md5(jsonb_build_array(
    btrim(p_delivery_address),
    coalesce(p_notes, ''),
    coalesce(nullif(btrim(p_recipient_name), ''), ''),
    coalesce(nullif(btrim(p_recipient_phone), ''), ''),
    p_require_single_item
  )::text);

  insert into public.order_checkouts (
    user_id, idempotency_key, request_fingerprint
  )
  values (
    p_user_id, p_idempotency_key, request_fingerprint
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into checkout_id;

  inserted_checkout := found;
  if not inserted_checkout then
    select c.id, c.request_fingerprint
    into checkout_id, existing_fingerprint
    from public.order_checkouts as c
    where c.user_id = p_user_id
      and c.idempotency_key = p_idempotency_key
    for update;

    if existing_fingerprint is distinct from request_fingerprint then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_KEY_REUSED';
    end if;

    select jsonb_build_object(
      'checkout_id', checkout_id,
      'orders', coalesce(
        jsonb_agg(jsonb_build_object(
          'id', o.id,
          'order_number', o.order_number,
          'status', o.status,
          'total_amount', o.total_amount
        ) order by o.created_at, o.id),
        '[]'::jsonb
      )
    )
    into result
    from public.orders as o
    where o.checkout_id = checkout_id;

    if jsonb_array_length(result -> 'orders') = 0 then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENT_CHECKOUT_INCOMPLETE';
    end if;
    return result;
  end if;

  perform 1
  from public.cart_items as ci
  join public.products as p on p.id = ci.product_id
  join public.merchants as m on m.id = p.merchant_id
  where ci.user_id = p_user_id
  order by p.id
  for update of ci, p, m;

  select count(*), coalesce(sum(p.price * ci.quantity), 0)::numeric(12, 2)
  into cart_count, cart_subtotal
  from public.cart_items as ci
  join public.products as p on p.id = ci.product_id
  where ci.user_id = p_user_id;

  if cart_count = 0 then
    raise exception using errcode = 'P0001', message = 'CART_EMPTY';
  end if;
  if p_require_single_item and cart_count <> 1 then
    raise exception using errcode = 'P0001', message = 'SINGLE_ITEM_CHECKOUT_REQUIRED';
  end if;
  if exists (
    select 1
    from public.cart_items as ci
    join public.products as p on p.id = ci.product_id
    join public.merchants as m on m.id = p.merchant_id
    where ci.user_id = p_user_id
      and (not p.is_available or m.status <> 'active' or p.stock_quantity < ci.quantity)
  ) then
    raise exception using errcode = 'P0001', message = 'CART_ITEM_UNAVAILABLE';
  end if;

  perform set_config('app.order_actor_id', p_user_id::text, true);

  for merchant_total in
    select
      p.merchant_id,
      sum(p.price * ci.quantity)::numeric(12, 2) as subtotal,
      m.name as merchant_name,
      m.phone as merchant_phone,
      m.address as merchant_address,
      m.latitude as merchant_latitude,
      m.longitude as merchant_longitude,
      pr.full_name as customer_name,
      pr.phone as customer_phone
    from public.cart_items as ci
    join public.products as p on p.id = ci.product_id
    join public.merchants as m on m.id = p.merchant_id
    join public.profiles as pr on pr.id = p_user_id
    where ci.user_id = p_user_id
    group by
      p.merchant_id, m.name, m.phone, m.address, m.latitude, m.longitude,
      pr.full_name, pr.phone
    order by p.merchant_id
  loop
    delivery_allocation := round(500::numeric * merchant_total.subtotal / cart_subtotal, 2);
    service_allocation := round(200::numeric * merchant_total.subtotal / cart_subtotal, 2);

    order_id := gen_random_uuid();
    if primary_order_id is null then
      primary_order_id := order_id;
    end if;

    insert into public.orders (
      id, order_number, checkout_id, user_id, merchant_id, status,
      subtotal, delivery_fee, service_fee, total_amount, payment_method, payment_status,
      delivery_address, notes, recipient_name, recipient_phone,
      customer_name_snapshot, customer_phone_snapshot,
      merchant_name_snapshot, merchant_phone_snapshot, merchant_address_snapshot,
      merchant_latitude_snapshot, merchant_longitude_snapshot
    )
    values (
      order_id,
      'ORD-' || upper(substr(replace(order_id::text, '-', ''), 1, 12)),
      checkout_id,
      p_user_id,
      merchant_total.merchant_id,
      'pending',
      merchant_total.subtotal,
      delivery_allocation,
      service_allocation,
      merchant_total.subtotal + delivery_allocation + service_allocation,
      'cash_on_delivery',
      'due',
      btrim(p_delivery_address),
      nullif(btrim(coalesce(p_notes, '')), ''),
      nullif(btrim(coalesce(p_recipient_name, '')), ''),
      nullif(btrim(coalesce(p_recipient_phone, '')), ''),
      coalesce(nullif(btrim(merchant_total.customer_name), ''), 'Customer'),
      merchant_total.customer_phone,
      merchant_total.merchant_name,
      merchant_total.merchant_phone,
      merchant_total.merchant_address,
      merchant_total.merchant_latitude,
      merchant_total.merchant_longitude
    );

    insert into public.order_items (
      order_id, product_id, product_name, category, unit, image_url,
      quantity, unit_price, total_price
    )
    select
      order_id, p.id, p.name, p.category, p.unit, p.image_url,
      ci.quantity, p.price, p.price * ci.quantity
    from public.cart_items as ci
    join public.products as p on p.id = ci.product_id
    where ci.user_id = p_user_id
      and p.merchant_id = merchant_total.merchant_id;

    delivery_allocated := delivery_allocated + delivery_allocation;
    service_allocated := service_allocated + service_allocation;
  end loop;

  delivery_residual := 500 - delivery_allocated;
  service_residual := 200 - service_allocated;
  if delivery_residual <> 0 or service_residual <> 0 then
    update public.orders as o
    set delivery_fee = o.delivery_fee + delivery_residual,
        service_fee = o.service_fee + service_residual,
        total_amount = o.total_amount + delivery_residual + service_residual
    where o.id = primary_order_id;
  end if;

  update public.order_checkouts as c
  set subtotal = cart_subtotal,
      delivery_fee = 500,
      service_fee = 200,
      total_amount = cart_subtotal + 700
  where c.id = checkout_id;

  update public.products as p
  set stock_quantity = p.stock_quantity - ci.quantity,
      is_available = case when p.stock_quantity - ci.quantity = 0 then false else p.is_available end
  from public.cart_items as ci
  where ci.user_id = p_user_id
    and ci.product_id = p.id;

  delete from public.cart_items
  where user_id = p_user_id;

  select jsonb_build_object(
    'checkout_id', checkout_id,
    'orders', coalesce(
      jsonb_agg(jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'status', o.status,
        'total_amount', o.total_amount
      ) order by o.created_at, o.id),
      '[]'::jsonb
    )
  )
  into result
  from public.orders as o
  where o.checkout_id = checkout_id;

  return result;
end;
$$;

create or replace function public.transition_order(
  p_actor_id uuid,
  p_order_id uuid,
  p_target_status text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text;
  actor_status text;
  current_order public.orders%rowtype;
  is_merchant_owner boolean;
  is_assigned_driver boolean;
begin
  if p_actor_id is null or p_order_id is null
    or p_target_status not in ('accepted', 'preparing', 'ready', 'in_transit', 'delivered')
    or coalesce(length(p_notes), 0) > 1000
  then
    raise exception using errcode = 'P0001', message = 'INVALID_ORDER_TRANSITION';
  end if;

  select p.role::text, p.verification_status::text
  into actor_role, actor_status
  from public.profiles as p
  where p.id = p_actor_id;

  select o.* into current_order
  from public.orders as o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;

  select exists (
    select 1 from public.merchants as m
    where m.id = current_order.merchant_id and m.user_id = p_actor_id
  ) into is_merchant_owner;

  is_assigned_driver := current_order.driver_id = p_actor_id;

  if actor_role = 'merchant' and actor_status = 'approved' and is_merchant_owner
    and ((current_order.status = 'pending' and p_target_status = 'accepted')
      or (current_order.status = 'accepted' and p_target_status = 'preparing')
      or (current_order.status = 'preparing' and p_target_status = 'ready'))
  then
    null;
  elsif actor_role = 'driver' and actor_status = 'approved' and is_assigned_driver
    and ((current_order.status = 'ready' and p_target_status = 'in_transit')
      or (current_order.status = 'in_transit' and p_target_status = 'delivered'))
  then
    null;
  else
    raise exception using errcode = 'P0001', message = 'ORDER_TRANSITION_NOT_ALLOWED';
  end if;

  perform set_config('app.order_actor_id', p_actor_id::text, true);

  update public.orders as o
  set status = p_target_status,
      notes = coalesce(nullif(btrim(coalesce(p_notes, '')), ''), o.notes)
  where o.id = p_order_id;

  if p_target_status = 'delivered' then
    update public.drivers as d
    set total_deliveries = d.total_deliveries + 1
    where d.user_id = p_actor_id;
  end if;

  return jsonb_build_object('id', p_order_id, 'status', p_target_status);
end;
$$;

create or replace function public.claim_order(
  p_actor_id uuid,
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text;
  actor_status text;
  current_status text;
  current_driver uuid;
  driver_name text;
  driver_phone text;
begin
  if p_actor_id is null or p_order_id is null then
    raise exception using errcode = 'P0001', message = 'INVALID_ORDER_ID';
  end if;

  select p.role::text, p.verification_status::text
  into actor_role, actor_status
  from public.profiles as p
  where p.id = p_actor_id;

  if actor_role is distinct from 'driver' or actor_status is distinct from 'approved'
    or not exists (select 1 from public.drivers d where d.user_id = p_actor_id)
  then
    raise exception using errcode = 'P0001', message = 'APPROVED_DRIVER_REQUIRED';
  end if;

  select p.full_name, p.phone
  into driver_name, driver_phone
  from public.profiles as p
  where p.id = p_actor_id;

  select o.status, o.driver_id
  into current_status, current_driver
  from public.orders as o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;
  if current_status <> 'ready' or current_driver is not null then
    raise exception using errcode = 'P0001', message = 'ORDER_ALREADY_CLAIMED';
  end if;

  perform set_config('app.order_actor_id', p_actor_id::text, true);

  update public.orders
  set driver_id = p_actor_id,
      driver_name_snapshot = driver_name,
      driver_phone_snapshot = driver_phone,
      status = 'in_transit'
  where id = p_order_id;

  return jsonb_build_object('id', p_order_id, 'status', 'in_transit');
end;
$$;

create or replace function public.cancel_order(
  p_actor_id uuid,
  p_order_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_order public.orders%rowtype;
  actor_role text;
  actor_status text;
begin
  if p_actor_id is null or p_order_id is null
    or coalesce(length(p_reason), 0) > 1000
  then
    raise exception using errcode = 'P0001', message = 'INVALID_CANCELLATION_INPUT';
  end if;

  select p.role::text, p.verification_status::text
  into actor_role, actor_status
  from public.profiles as p
  where p.id = p_actor_id;

  select o.* into current_order
  from public.orders as o
  where o.id = p_order_id
  for update;

  if not found or current_order.user_id <> p_actor_id
    or actor_role is distinct from 'consumer'
    or actor_status is distinct from 'not_required'
    or current_order.status not in ('pending', 'accepted')
  then
    raise exception using errcode = 'P0001', message = 'ORDER_CANNOT_BE_CANCELLED';
  end if;

  perform set_config('app.order_actor_id', p_actor_id::text, true);

  update public.orders
  set status = 'cancelled',
      cancellation_reason = nullif(btrim(coalesce(p_reason, '')), '')
  where id = p_order_id;

  return jsonb_build_object('id', p_order_id, 'status', 'cancelled');
end;
$$;

create or replace function public.change_order_delivery_address(
  p_actor_id uuid,
  p_order_id uuid,
  p_address text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_order public.orders%rowtype;
  actor_role text;
  actor_status text;
begin
  if p_actor_id is null or p_order_id is null
    or p_address is null
    or length(btrim(p_address)) not between 1 and 500
  then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY_ADDRESS';
  end if;

  select p.role::text, p.verification_status::text
  into actor_role, actor_status
  from public.profiles as p
  where p.id = p_actor_id;

  select o.* into current_order
  from public.orders as o
  where o.id = p_order_id
  for update;

  if not found or current_order.user_id <> p_actor_id
    or actor_role is distinct from 'consumer'
    or actor_status is distinct from 'not_required'
    or current_order.status not in ('pending', 'accepted')
  then
    raise exception using errcode = 'P0001', message = 'ORDER_ADDRESS_CANNOT_BE_CHANGED';
  end if;

  update public.orders
  set delivery_address = btrim(p_address)
  where id = p_order_id;

  return jsonb_build_object('id', p_order_id);
end;
$$;

create or replace function public.change_order_notes(
  p_actor_id uuid,
  p_order_id uuid,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_order public.orders%rowtype;
  actor_role text;
  actor_status text;
begin
  if p_actor_id is null or p_order_id is null
    or coalesce(length(p_notes), 0) > 1000
  then
    raise exception using errcode = 'P0001', message = 'INVALID_ORDER_NOTES';
  end if;

  select p.role::text, p.verification_status::text
  into actor_role, actor_status
  from public.profiles as p
  where p.id = p_actor_id;

  select o.* into current_order
  from public.orders as o
  where o.id = p_order_id
  for update;

  if not found or current_order.user_id <> p_actor_id
    or actor_role is distinct from 'consumer'
    or actor_status is distinct from 'not_required'
    or current_order.status not in ('pending', 'accepted')
  then
    raise exception using errcode = 'P0001', message = 'ORDER_NOTES_CANNOT_BE_CHANGED';
  end if;

  update public.orders
  set notes = nullif(btrim(coalesce(p_notes, '')), '')
  where id = p_order_id;

  return jsonb_build_object('id', p_order_id);
end;
$$;

alter table public.order_checkouts enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

drop policy if exists "Home participants can view related orders" on public.orders;
create policy orders_authorized_participant_select
on public.orders for select to authenticated
using (
  (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'consumer'
        and p.verification_status = 'not_required'
    )
  )
  or (
    exists (
      select 1 from public.merchants m
      where m.id = orders.merchant_id
        and m.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'merchant'
        and p.verification_status = 'approved'
    )
  )
  or (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'driver'
        and p.verification_status = 'approved'
    )
    and (
      driver_id = (select auth.uid())
      or (driver_id is null and status = 'ready')
    )
  )
);

drop policy if exists order_items_participant_select on public.order_items;
create policy order_items_participant_select
on public.order_items for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
  )
);

drop policy if exists order_status_history_participant_select on public.order_status_history;
create policy order_status_history_participant_select
on public.order_status_history for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_status_history.order_id
  )
);

revoke all on public.order_checkouts from public, anon, authenticated;
revoke insert, update, delete on public.orders from public, anon, authenticated;
revoke all on public.order_items from public, anon, authenticated;
revoke all on public.order_status_history from public, anon, authenticated;
grant select on public.orders, public.order_items, public.order_status_history to authenticated;

revoke all on function public.record_order_status_history() from public, anon, authenticated;
revoke all on function public.create_orders_from_cart(uuid, text, text, text, text, text, boolean)
  from public, anon, authenticated;
revoke all on function public.transition_order(uuid, uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.claim_order(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.cancel_order(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.change_order_delivery_address(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.change_order_notes(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_orders_from_cart(uuid, text, text, text, text, text, boolean)
  to service_role;
grant execute on function public.transition_order(uuid, uuid, text, text)
  to service_role;
grant execute on function public.claim_order(uuid, uuid)
  to service_role;
grant execute on function public.cancel_order(uuid, uuid, text)
  to service_role;
grant execute on function public.change_order_delivery_address(uuid, uuid, text)
  to service_role;
grant execute on function public.change_order_notes(uuid, uuid, text)
  to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'orders'
    ) then
      alter publication supabase_realtime add table public.orders;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'order_items'
    ) then
      alter publication supabase_realtime add table public.order_items;
    end if;
  end if;
end;
$$;
