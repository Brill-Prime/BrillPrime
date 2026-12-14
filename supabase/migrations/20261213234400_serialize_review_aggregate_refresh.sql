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
    perform 1
    from public.merchants m
    where m.id = p_target_id
    for no key update;
    if not found then
      return;
    end if;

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
    perform 1
    from public.products product
    where product.id = p_target_id
    for no key update;
    if not found then
      return;
    end if;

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
