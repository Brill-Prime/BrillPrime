create table if not exists public.merchants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null,
  business_type text,
  address text,
  phone text,
  description text,
  latitude double precision,
  longitude double precision,
  rating numeric(3, 2) not null default 0 check (rating >= 0 and rating <= 5),
  is_open boolean not null default true,
  status text not null default 'active' check (status in ('active', 'inactive', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (latitude is null or latitude between -90 and 90),
  check (longitude is null or longitude between -180 and 180)
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  is_available boolean not null default false,
  rating numeric(3, 2) not null default 0 check (rating >= 0 and rating <= 5),
  total_deliveries integer not null default 0 check (total_deliveries >= 0),
  vehicle_type text,
  vehicle_plate text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references public.profiles (id) on delete restrict,
  merchant_id uuid not null references public.merchants (id) on delete restrict,
  driver_id uuid references public.profiles (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'preparing', 'ready', 'in_transit', 'delivered', 'cancelled', 'rejected')),
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  delivery_address text,
  delivery_latitude double precision,
  delivery_longitude double precision,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (delivery_latitude is null or delivery_latitude between -90 and 90),
  check (delivery_longitude is null or delivery_longitude between -180 and 180)
);

create table if not exists public.driver_locations (
  driver_id uuid primary key references public.profiles (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  heading double precision check (heading is null or heading between 0 and 360),
  speed double precision check (speed is null or speed >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('consumer', 'merchant', 'driver')),
  type text not null,
  title text not null,
  message text not null,
  data jsonb not null default '{}'::jsonb,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists merchants_active_location_idx
  on public.merchants (status, latitude, longitude);
create index if not exists drivers_user_id_idx
  on public.drivers (user_id);
create index if not exists drivers_available_idx
  on public.drivers (is_available) where is_available;
create index if not exists orders_consumer_created_idx
  on public.orders (user_id, created_at desc);
create index if not exists orders_merchant_created_idx
  on public.orders (merchant_id, created_at desc);
create index if not exists orders_merchant_delivered_idx
  on public.orders (merchant_id, delivered_at desc) where status = 'delivered';
create index if not exists orders_driver_status_created_idx
  on public.orders (driver_id, status, created_at desc);
create index if not exists orders_available_driver_idx
  on public.orders (status, created_at desc) where driver_id is null;
create index if not exists driver_locations_updated_idx
  on public.driver_locations (updated_at desc);
create index if not exists notifications_unread_user_idx
  on public.notifications (user_id, role, created_at desc) where not read;

create or replace function public.home_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger home_merchants_set_updated_at
  before update on public.merchants
  for each row execute function public.home_set_updated_at();
create trigger home_drivers_set_updated_at
  before update on public.drivers
  for each row execute function public.home_set_updated_at();

create or replace function public.home_set_order_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status = 'delivered' then
    if tg_op = 'INSERT' then
      new.delivered_at := coalesce(new.delivered_at, now());
    elsif old.status is distinct from new.status then
      new.delivered_at := coalesce(new.delivered_at, now());
    end if;
  end if;
  return new;
end;
$$;

create trigger home_orders_set_timestamps
  before insert or update on public.orders
  for each row execute function public.home_set_order_timestamps();

create or replace function public.home_set_notification_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is null then
    select p.role::text into new.role
    from public.profiles as p
    where p.id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger home_notifications_set_role
  before insert on public.notifications
  for each row execute function public.home_set_notification_role();

create or replace function public.home_create_order_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  merchant_owner uuid;
begin
  select m.user_id into merchant_owner
  from public.merchants as m
  where m.id = new.merchant_id;

  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, role, type, title, message, data, read)
    values
      (new.user_id, 'consumer', 'order', 'Order received', 'Your order has been received.', jsonb_build_object('order_id', new.id), false),
      (merchant_owner, 'merchant', 'order', 'New order', 'A new order is ready for your attention.', jsonb_build_object('order_id', new.id), false);
  elsif old.status is distinct from new.status then
    insert into public.notifications (user_id, role, type, title, message, data, read)
    values (
      new.user_id,
      'consumer',
      'order',
      'Order updated',
      'Your order status is now ' || replace(new.status, '_', ' ') || '.',
      jsonb_build_object('order_id', new.id, 'status', new.status),
      false
    );
  end if;

  if new.driver_id is not null and tg_op = 'INSERT' then
    insert into public.notifications (user_id, role, type, title, message, data, read)
    values (
      new.driver_id,
      'driver',
      'order',
      'Delivery assigned',
      'A delivery has been assigned to you.',
      jsonb_build_object('order_id', new.id),
      false
    );
  elsif new.driver_id is not null and old.driver_id is distinct from new.driver_id then
    insert into public.notifications (user_id, role, type, title, message, data, read)
    values (
      new.driver_id,
      'driver',
      'order',
      'Delivery assigned',
      'A delivery has been assigned to you.',
      jsonb_build_object('order_id', new.id),
      false
    );
  end if;

  return new;
end;
$$;

create trigger home_orders_create_notifications
  after insert or update of status, driver_id on public.orders
  for each row execute function public.home_create_order_notifications();

revoke all on function public.home_set_updated_at() from public, anon, authenticated;
revoke all on function public.home_set_order_timestamps() from public, anon, authenticated;
revoke all on function public.home_set_notification_role() from public, anon, authenticated;
revoke all on function public.home_create_order_notifications() from public, anon, authenticated;

alter table public.merchants enable row level security;
alter table public.drivers enable row level security;
alter table public.orders enable row level security;
alter table public.driver_locations enable row level security;
alter table public.notifications enable row level security;

grant select on public.merchants, public.drivers, public.orders, public.driver_locations, public.notifications
  to authenticated;
grant update (is_available) on public.drivers to authenticated;
grant insert, update on public.driver_locations to authenticated;
grant delete on public.notifications to authenticated;

create policy "Home users can view active merchants and their own profile"
  on public.merchants for select to authenticated
  using (status = 'active' or user_id = (select auth.uid()));

create policy "Home users can view their own driver profile"
  on public.drivers for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Drivers can update their own availability"
  on public.drivers for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  );

create policy "Home participants can view related orders"
  on public.orders for select to authenticated
  using (
    user_id = (select auth.uid())
    or driver_id = (select auth.uid())
    or exists (
      select 1 from public.merchants m
      where m.id = orders.merchant_id and m.user_id = (select auth.uid())
    )
    or (
      driver_id is null
      and status = 'ready'
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'driver'
      )
    )
  );

create policy "Drivers can view their own location"
  on public.driver_locations for select to authenticated
  using (driver_id = (select auth.uid()));

create policy "Order participants can view driver locations"
  on public.driver_locations for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.driver_id = driver_locations.driver_id
        and (
          o.user_id = (select auth.uid())
          or exists (
            select 1 from public.merchants m
            where m.id = o.merchant_id and m.user_id = (select auth.uid())
          )
        )
        and o.status in ('accepted', 'preparing', 'ready', 'in_transit')
    )
  );

create policy "Drivers can publish their own location"
  on public.driver_locations for insert to authenticated
  with check (
    driver_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  );

create policy "Drivers can update their own location"
  on public.driver_locations for update to authenticated
  using (
    driver_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  )
  with check (
    driver_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  );

create policy "Users can view their own notifications"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can delete their own notifications"
  on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace view public.home_related_profiles
with (security_barrier = true)
as
select p.id, p.full_name
from public.profiles as p
where p.id = (select auth.uid())
  or exists (
    select 1 from public.orders o
    where o.driver_id = p.id and o.user_id = (select auth.uid())
      and o.status in ('accepted', 'preparing', 'ready', 'in_transit')
  );

grant select on public.home_related_profiles to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['merchants', 'drivers', 'orders', 'driver_locations', 'notifications']
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end;
$$;
