create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null default 'General' check (char_length(btrim(category)) between 1 and 100),
  unit text not null default 'piece' check (char_length(btrim(unit)) between 1 and 50),
  price numeric(12, 2) not null check (price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_merchant_created_idx
  on public.products (merchant_id, created_at desc);
create index if not exists products_category_available_idx
  on public.products (category, is_available);
create index if not exists products_price_available_idx
  on public.products (price, is_available);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

alter table public.products enable row level security;

revoke all on public.products from anon, authenticated;
grant select on public.products to authenticated;

create or replace function public.is_approved_merchant(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.role = 'merchant'
      and p.verification_status = 'approved'
  );
$$;

revoke all on function public.is_approved_merchant(uuid) from public, anon, authenticated;
grant execute on function public.is_approved_merchant(uuid) to authenticated;

drop policy if exists "Home users can view active merchants and their own profile"
  on public.merchants;
create policy "Approved merchants and their owners can view merchants"
  on public.merchants for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      status = 'active'
      and public.is_approved_merchant(user_id)
    )
  );

drop policy if exists products_select_visible on public.products;
create policy products_select_visible
  on public.products for select to authenticated
  using (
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
  );
