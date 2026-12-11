create extension if not exists pg_trgm with schema extensions;

create index if not exists merchants_name_trgm_idx
  on public.merchants using gin (name extensions.gin_trgm_ops);
create index if not exists merchants_address_trgm_idx
  on public.merchants using gin (address extensions.gin_trgm_ops);
create index if not exists merchants_business_type_trgm_idx
  on public.merchants using gin (business_type extensions.gin_trgm_ops);
create index if not exists merchants_status_rating_idx
  on public.merchants (status, rating desc);

create index if not exists products_name_trgm_idx
  on public.products using gin (name extensions.gin_trgm_ops);
create index if not exists products_description_trgm_idx
  on public.products using gin (description extensions.gin_trgm_ops);
create index if not exists products_category_trgm_idx
  on public.products using gin (category extensions.gin_trgm_ops);

create or replace function public.search_catalog(
  p_query text,
  p_category text default null,
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_min_rating numeric default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  item_type text,
  id uuid,
  name text,
  description text,
  category text,
  unit text,
  price numeric,
  stock_quantity integer,
  image_url text,
  merchant_id uuid,
  merchant_name text,
  merchant_address text,
  rating numeric,
  is_open boolean,
  rank real
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  normalized_query text;
  escaped_query text;
  category_filter text;
  safe_limit integer;
  safe_offset integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  normalized_query := lower(btrim(coalesce(p_query, '')));
  if char_length(normalized_query) > 200 then
    raise exception 'Search query must be 200 characters or fewer'
      using errcode = '22023';
  end if;
  if char_length(normalized_query) < 3 then
    return;
  end if;

  escaped_query := replace(replace(replace(normalized_query, '\\', '\\\\'), '%', '\\%'), '_', '\\_');
  category_filter := nullif(btrim(coalesce(p_category, '')), '');
  if category_filter is not null and char_length(category_filter) > 100 then
    raise exception 'Category must be 100 characters or fewer'
      using errcode = '22023';
  end if;

  if p_min_price is not null and p_min_price < 0 then
    raise exception 'Minimum price cannot be negative'
      using errcode = '22023';
  end if;
  if p_max_price is not null and p_max_price < 0 then
    raise exception 'Maximum price cannot be negative'
      using errcode = '22023';
  end if;
  if p_min_price is not null and p_max_price is not null and p_min_price > p_max_price then
    raise exception 'Minimum price cannot exceed maximum price'
      using errcode = '22023';
  end if;
  if p_min_rating is not null and (p_min_rating < 0 or p_min_rating > 5) then
    raise exception 'Minimum rating must be between 0 and 5'
      using errcode = '22023';
  end if;

  safe_limit := least(greatest(coalesce(p_limit, 20), 1), 50);
  safe_offset := least(greatest(coalesce(p_offset, 0), 0), 10000);

  return query
  with merchant_matches as (
    select
      'merchant'::text as item_type,
      m.id,
      m.name,
      m.description,
      m.business_type as category,
      null::text as unit,
      null::numeric as price,
      null::integer as stock_quantity,
      null::text as image_url,
      m.id as merchant_id,
      m.name as merchant_name,
      m.address as merchant_address,
      m.rating,
      m.is_open,
      (
        case
          when lower(m.name) = normalized_query then 1000.0
          when lower(m.name) like (escaped_query || '%') escape '\' then 500.0
          else 0.0
        end
        + extensions.similarity(lower(m.name), normalized_query) * 100.0
        + case
            when coalesce(m.address, '') <> ''
              then extensions.similarity(lower(m.address), normalized_query) * 25.0
            else 0.0
          end
      )::real as rank
    from public.merchants m
    where
      (
        lower(m.name) like ('%' || escaped_query || '%') escape '\'
        or lower(coalesce(m.address, '')) like ('%' || escaped_query || '%') escape '\'
        or lower(coalesce(m.business_type, '')) like ('%' || escaped_query || '%') escape '\'
        or extensions.similarity(lower(m.name), normalized_query) >= 0.2
        or extensions.similarity(lower(coalesce(m.address, '')), normalized_query) >= 0.2
      )
      and (
        category_filter is null
        or lower(coalesce(m.business_type, '')) = lower(category_filter)
      )
      and (p_min_rating is null or m.rating >= p_min_rating)
  ),
  product_matches as (
    select
      'commodity'::text as item_type,
      p.id,
      p.name,
      p.description,
      p.category,
      p.unit,
      p.price,
      p.stock_quantity,
      p.image_url,
      p.merchant_id,
      m.name as merchant_name,
      m.address as merchant_address,
      m.rating,
      m.is_open,
      (
        case
          when lower(p.name) = normalized_query then 1000.0
          when lower(p.name) like (escaped_query || '%') escape '\' then 500.0
          else 0.0
        end
        + extensions.similarity(lower(p.name), normalized_query) * 100.0
        + case
            when p.category is not null
              then extensions.similarity(lower(p.category), normalized_query) * 25.0
            else 0.0
          end
      )::real as rank
    from public.products p
    join public.merchants m on m.id = p.merchant_id
    where
      p.is_available = true
      and (
        lower(p.name) like ('%' || escaped_query || '%') escape '\'
        or lower(coalesce(p.description, '')) like ('%' || escaped_query || '%') escape '\'
        or lower(coalesce(p.category, '')) like ('%' || escaped_query || '%') escape '\'
        or lower(coalesce(m.name, '')) like ('%' || escaped_query || '%') escape '\'
        or extensions.similarity(lower(p.name), normalized_query) >= 0.2
        or extensions.similarity(lower(p.category), normalized_query) >= 0.2
        or extensions.similarity(lower(coalesce(m.name, '')), normalized_query) >= 0.2
      )
      and (
        category_filter is null
        or lower(p.category) = lower(category_filter)
      )
      and (p_min_price is null or p.price >= p_min_price)
      and (p_max_price is null or p.price <= p_max_price)
      and (p_min_rating is null or m.rating >= p_min_rating)
  ),
  matches as (
    select * from merchant_matches
    union all
    select * from product_matches
  )
  select *
  from matches
  order by rank desc, name asc
  limit safe_limit
  offset safe_offset;
end;
$$;

revoke all on function public.search_catalog(text, text, numeric, numeric, numeric, integer, integer)
  from public, anon, authenticated;
grant execute on function public.search_catalog(text, text, numeric, numeric, numeric, integer, integer)
  to authenticated;
