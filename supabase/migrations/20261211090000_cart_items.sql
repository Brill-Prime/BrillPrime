create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cart_items_user_product_unique unique (user_id, product_id)
);

create index if not exists cart_items_user_created_idx
  on public.cart_items (user_id, created_at desc);

drop trigger if exists cart_items_set_updated_at on public.cart_items;
create trigger cart_items_set_updated_at
before update on public.cart_items
for each row execute function public.set_updated_at();

alter table public.cart_items enable row level security;
revoke all on public.cart_items from anon, authenticated;
grant select, delete on public.cart_items to authenticated;
grant insert (user_id, product_id, quantity) on public.cart_items to authenticated;
grant update (quantity) on public.cart_items to authenticated;

drop policy if exists cart_items_select_own on public.cart_items;
create policy cart_items_select_own
  on public.cart_items for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'consumer'
    )
  );

drop policy if exists cart_items_insert_own on public.cart_items;
create policy cart_items_insert_own
  on public.cart_items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'consumer'
    )
    and exists (
      select 1
      from public.products p
      join public.merchants m on m.id = p.merchant_id
      where p.id = product_id
        and p.is_available = true
        and m.status = 'active'
        and public.is_approved_merchant(m.user_id)
    )
  );

drop policy if exists cart_items_update_own on public.cart_items;
create policy cart_items_update_own
  on public.cart_items for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'consumer'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'consumer'
    )
    and exists (
      select 1
      from public.products p
      join public.merchants m on m.id = p.merchant_id
      where p.id = product_id
        and p.is_available = true
        and m.status = 'active'
        and public.is_approved_merchant(m.user_id)
    )
  );

drop policy if exists cart_items_delete_own on public.cart_items;
create policy cart_items_delete_own
  on public.cart_items for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'consumer'
    )
  );

drop policy if exists products_select_visible on public.products;
create policy products_select_visible
  on public.products for select to authenticated
  using (
    (
      is_available = true
      and exists (
        select 1
        from public.merchants m
        where m.id = products.merchant_id
          and (
            m.user_id = (select auth.uid())
            or (
              m.status = 'active'
              and public.is_approved_merchant(m.user_id)
            )
          )
      )
    )
    or exists (
      select 1
      from public.cart_items ci
      where ci.product_id = products.id
        and ci.user_id = (select auth.uid())
    )
  );

create or replace function public.cart_add_item(
  p_product_id uuid,
  p_quantity integer
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart_item_id uuid;
begin
  if v_user_id is null
    or p_product_id is null
    or p_quantity is null
    or p_quantity < 1
    or p_quantity > 99
  then
    raise exception using
      errcode = '22023',
      message = 'Invalid cart item';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
      and p.role = 'consumer'
  ) then
    raise exception using
      errcode = '42501',
      message = 'Consumer access required';
  end if;

  if not exists (
    select 1
    from public.products p
    join public.merchants m on m.id = p.merchant_id
    where p.id = p_product_id
      and p.is_available = true
      and m.status = 'active'
      and public.is_approved_merchant(m.user_id)
  ) then
    raise exception using
      errcode = '22023',
      message = 'Product is unavailable';
  end if;

  insert into public.cart_items (user_id, product_id, quantity)
  values (v_user_id, p_product_id, p_quantity)
  on conflict (user_id, product_id)
  do update
    set quantity = public.cart_items.quantity + excluded.quantity
    where public.cart_items.quantity + excluded.quantity <= 99
  returning id into v_cart_item_id;

  if v_cart_item_id is null then
    raise exception using
      errcode = '22023',
      message = 'Cart quantity limit exceeded';
  end if;
end;
$$;

revoke all on function public.cart_add_item(uuid, integer)
  from public, anon;
grant execute on function public.cart_add_item(uuid, integer) to authenticated;

create or replace function public.cart_refresh_items_for_product()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is null then
    raise exception using
      errcode = '22023',
      message = 'Product id is required';
  end if;

  update public.cart_items
  set updated_at = now()
  where product_id = new.id;

  return new;
end;
$$;

revoke all on function public.cart_refresh_items_for_product()
  from public, anon, authenticated;

drop trigger if exists products_refresh_cart_items on public.products;
create trigger products_refresh_cart_items
after update of name, category, unit, price, image_url, merchant_id, is_available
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
)
execute function public.cart_refresh_items_for_product();

create or replace function public.cart_refresh_items_for_merchant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is null then
    raise exception using
      errcode = '22023',
      message = 'Merchant id is required';
  end if;

  update public.cart_items ci
  set updated_at = now()
  from public.products p
  where p.id = ci.product_id
    and p.merchant_id = new.id;

  return new;
end;
$$;

revoke all on function public.cart_refresh_items_for_merchant()
  from public, anon, authenticated;

drop trigger if exists merchants_refresh_cart_items on public.merchants;
create trigger merchants_refresh_cart_items
after update of name, status on public.merchants
for each row
when (old.name is distinct from new.name or old.status is distinct from new.status)
execute function public.cart_refresh_items_for_merchant();

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'cart_items'
  ) then
    alter publication supabase_realtime add table public.cart_items;
  end if;
end
$$;
