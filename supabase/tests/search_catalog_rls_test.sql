-- Run in an authenticated local Supabase test environment.
-- Replace user/merchant UUIDs and verify the return shape manually.

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

-- Unapproved or pending merchants must not appear in search results.
select count(*) as pending_merchant_results
from public.search_catalog(
  'test',
  null,
  null,
  null,
  null,
  50,
  0
) r
where r.item_type = 'merchant';

-- The RPC return shape is intentionally limited to public catalog fields:
-- item_type, id, name, description, category, unit, price, stock_quantity,
-- image_url, merchant_id, merchant_name, merchant_address, rating, is_open, rank.

-- Wildcard and SQL-style input must be returned or rejected safely.
select count(*) as wildcard_results
from public.search_catalog(
  '% _ '' OR 1=1 --',
  null,
  null,
  null,
  null,
  50,
  0
);

-- The RPC server limit must never return more than 50 rows.
select count(*) <= 50 as page_limit_enforced
from public.search_catalog(
  'test',
  null,
  null,
  null,
  null,
  1000,
  0
);
