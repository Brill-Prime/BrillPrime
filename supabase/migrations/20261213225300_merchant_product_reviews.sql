alter table public.merchants
  add column if not exists review_count integer not null default 0
    check (review_count >= 0);

alter table public.products
  add column if not exists rating numeric(3, 2) not null default 0
    check (rating >= 0 and rating <= 5),
  add column if not exists review_count integer not null default 0
    check (review_count >= 0);

grant select (review_count) on public.merchants to authenticated;

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  merchant_id uuid references public.merchants (id) on delete cascade,
  product_id uuid references public.products (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null check (char_length(btrim(comment)) between 1 and 1000),
  reviewer_first_name text not null
    check (char_length(btrim(reviewer_first_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reviews_exactly_one_target_check
    check ((merchant_id is null) <> (product_id is null))
);

create unique index reviews_one_per_user_merchant_idx
  on public.reviews (reviewer_id, merchant_id)
  where merchant_id is not null;
create unique index reviews_one_per_user_product_idx
  on public.reviews (reviewer_id, product_id)
  where product_id is not null;
create index reviews_merchant_created_idx
  on public.reviews (merchant_id, created_at desc, id desc)
  where merchant_id is not null;
create index reviews_product_created_idx
  on public.reviews (product_id, created_at desc, id desc)
  where product_id is not null;

alter table public.reviews enable row level security;
revoke all on public.reviews from public, anon, authenticated;

create or replace function public.review_target_is_visible(
  p_target_type text,
  p_target_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_target_type
    when 'merchant' then exists (
      select 1
      from public.merchants m
      join public.profiles p on p.id = m.user_id
      where m.id = p_target_id
        and m.status = 'active'
        and p.role = 'merchant'
        and p.verification_status = 'approved'
    )
    when 'product' then exists (
      select 1
      from public.products product
      join public.merchants m on m.id = product.merchant_id
      join public.profiles p on p.id = m.user_id
      where product.id = p_target_id
        and product.is_available
        and m.status = 'active'
        and p.role = 'merchant'
        and p.verification_status = 'approved'
    )
    else false
  end;
$$;

create or replace function public.refresh_review_target_aggregate(
  p_target_type text,
  p_target_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_target_type = 'merchant' then
    update public.merchants m
    set rating = coalesce((
          select round(avg(r.rating), 2)::numeric(3, 2)
          from public.reviews r
          where r.merchant_id = p_target_id
        ), 0),
        review_count = (
          select count(*)::integer
          from public.reviews r
          where r.merchant_id = p_target_id
        )
    where m.id = p_target_id;
  elsif p_target_type = 'product' then
    update public.products product
    set rating = coalesce((
          select round(avg(r.rating), 2)::numeric(3, 2)
          from public.reviews r
          where r.product_id = p_target_id
        ), 0),
        review_count = (
          select count(*)::integer
          from public.reviews r
          where r.product_id = p_target_id
        )
    where product.id = p_target_id;
  end if;
end;
$$;

create or replace function public.update_review_target_aggregate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.merchant_id is not null then
      perform public.refresh_review_target_aggregate('merchant', old.merchant_id);
    else
      perform public.refresh_review_target_aggregate('product', old.product_id);
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.merchant_id is distinct from new.merchant_id
      or old.product_id is distinct from new.product_id then
      if old.merchant_id is not null then
        perform public.refresh_review_target_aggregate('merchant', old.merchant_id);
      else
        perform public.refresh_review_target_aggregate('product', old.product_id);
      end if;
    end if;
  end if;

  if new.merchant_id is not null then
    perform public.refresh_review_target_aggregate('merchant', new.merchant_id);
  else
    perform public.refresh_review_target_aggregate('product', new.product_id);
  end if;
  return new;
end;
$$;

create trigger reviews_refresh_target_aggregate
  after insert or update or delete on public.reviews
  for each row execute function public.update_review_target_aggregate();

create or replace function public.submit_review(
  p_target_type text,
  p_target_id uuid,
  p_rating integer,
  p_comment text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer_id uuid := auth.uid();
  v_reviewer_first_name text;
  v_comment text := btrim(coalesce(p_comment, ''));
  v_review_id uuid;
begin
  if v_reviewer_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  if p_target_type is null or p_target_type not in ('merchant', 'product') or p_target_id is null then
    raise exception 'INVALID_REVIEW_TARGET' using errcode = '22023';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'INVALID_REVIEW_RATING' using errcode = '22023';
  end if;
  if char_length(v_comment) not between 1 and 1000 then
    raise exception 'INVALID_REVIEW_COMMENT' using errcode = '22023';
  end if;
  if not public.review_target_is_visible(p_target_type, p_target_id) then
    raise exception 'REVIEW_TARGET_UNAVAILABLE' using errcode = 'P0002';
  end if;

  select coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Anonymous')
  into v_reviewer_first_name
  from public.profiles p
  where p.id = v_reviewer_id;
  if v_reviewer_first_name is null then
    raise exception 'PROFILE_REQUIRED' using errcode = 'P0002';
  end if;

  if p_target_type = 'merchant' then
    insert into public.reviews (
      reviewer_id, merchant_id, rating, comment, reviewer_first_name
    )
    values (
      v_reviewer_id, p_target_id, p_rating, v_comment, v_reviewer_first_name
    )
    on conflict (reviewer_id, merchant_id) where merchant_id is not null
    do update set
      rating = excluded.rating,
      comment = excluded.comment,
      reviewer_first_name = excluded.reviewer_first_name,
      updated_at = now()
    returning id into v_review_id;
  else
    insert into public.reviews (
      reviewer_id, product_id, rating, comment, reviewer_first_name
    )
    values (
      v_reviewer_id, p_target_id, p_rating, v_comment, v_reviewer_first_name
    )
    on conflict (reviewer_id, product_id) where product_id is not null
    do update set
      rating = excluded.rating,
      comment = excluded.comment,
      reviewer_first_name = excluded.reviewer_first_name,
      updated_at = now()
    returning id into v_review_id;
  end if;

  return v_review_id;
end;
$$;

create or replace function public.get_reviews(
  p_target_type text,
  p_target_id uuid,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  rating smallint,
  comment text,
  reviewer_first_name text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_target_type is null or p_target_type not in ('merchant', 'product') or p_target_id is null then
    raise exception 'INVALID_REVIEW_TARGET' using errcode = '22023';
  end if;
  if not public.review_target_is_visible(p_target_type, p_target_id) then
    return;
  end if;

  if p_target_type = 'merchant' then
    return query
      select r.id, r.rating, r.comment, r.reviewer_first_name, r.created_at
      from public.reviews r
      where r.merchant_id = p_target_id
      order by r.created_at desc, r.id desc
      limit greatest(1, least(coalesce(p_limit, 20), 100))
      offset greatest(coalesce(p_offset, 0), 0);
  else
    return query
      select r.id, r.rating, r.comment, r.reviewer_first_name, r.created_at
      from public.reviews r
      where r.product_id = p_target_id
      order by r.created_at desc, r.id desc
      limit greatest(1, least(coalesce(p_limit, 20), 100))
      offset greatest(coalesce(p_offset, 0), 0);
  end if;
end;
$$;

create or replace function public.get_review_summary(
  p_target_type text,
  p_target_id uuid
)
returns table (
  average_rating numeric,
  review_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_target_type is null or p_target_type not in ('merchant', 'product') or p_target_id is null then
    raise exception 'INVALID_REVIEW_TARGET' using errcode = '22023';
  end if;
  if not public.review_target_is_visible(p_target_type, p_target_id) then
    return;
  end if;

  if p_target_type = 'merchant' then
    return query
      select m.rating::numeric, m.review_count::bigint
      from public.merchants m
      where m.id = p_target_id;
  else
    return query
      select product.rating::numeric, product.review_count::bigint
      from public.products product
      where product.id = p_target_id;
  end if;
end;
$$;

create or replace function public.get_my_review(
  p_target_type text,
  p_target_id uuid
)
returns table (
  id uuid,
  rating smallint,
  comment text,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  if p_target_type is null or p_target_type not in ('merchant', 'product') or p_target_id is null then
    raise exception 'INVALID_REVIEW_TARGET' using errcode = '22023';
  end if;
  if not public.review_target_is_visible(p_target_type, p_target_id) then
    return;
  end if;

  if p_target_type = 'merchant' then
    return query
      select r.id, r.rating, r.comment, r.updated_at
      from public.reviews r
      where r.merchant_id = p_target_id
        and r.reviewer_id = auth.uid();
  else
    return query
      select r.id, r.rating, r.comment, r.updated_at
      from public.reviews r
      where r.product_id = p_target_id
        and r.reviewer_id = auth.uid();
  end if;
end;
$$;

revoke all on function public.review_target_is_visible(text, uuid)
  from public, anon, authenticated;
revoke all on function public.refresh_review_target_aggregate(text, uuid)
  from public, anon, authenticated;
revoke all on function public.update_review_target_aggregate()
  from public, anon, authenticated;
revoke all on function public.submit_review(text, uuid, integer, text)
  from public, anon, authenticated;
revoke all on function public.get_reviews(text, uuid, integer, integer)
  from public, anon, authenticated;
revoke all on function public.get_review_summary(text, uuid)
  from public, anon, authenticated;
revoke all on function public.get_my_review(text, uuid)
  from public, anon, authenticated;

grant execute on function public.submit_review(text, uuid, integer, text)
  to anon, authenticated;
grant execute on function public.get_reviews(text, uuid, integer, integer)
  to anon, authenticated;
grant execute on function public.get_review_summary(text, uuid)
  to anon, authenticated;
grant execute on function public.get_my_review(text, uuid)
  to anon, authenticated;
