revoke select on public.merchants from authenticated;

grant select (
  id,
  user_id,
  name,
  business_type,
  address,
  description,
  latitude,
  longitude,
  rating,
  is_open,
  status,
  created_at,
  updated_at
) on public.merchants to authenticated;
