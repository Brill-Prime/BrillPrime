-- Run in an authenticated Supabase local test environment.
-- Replace UUIDs and expect each assertion to succeed.

-- Setup: set auth.uid() through the JWT claim.
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

-- User A settings/favourites/notifications remain isolated from user B.
insert into public.user_settings (user_id)
values ('11111111-1111-1111-1111-111111111111')
on conflict (user_id) do nothing;

insert into public.favourites (user_id, item_type, item_id)
values ('11111111-1111-1111-1111-111111111111', 'commodity', 'a-item')
on conflict (user_id, item_type, item_id) do nothing;

insert into public.notifications (
  id, user_id, role, type, title, message, data, read
) values (
  gen_random_uuid(),
  '11111111-1111-1111-1111-111111111111',
  'consumer',
  'system',
  'Test',
  'Client insert must fail',
  '{}'::jsonb,
  false
) returning id;

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

select 'settings_cross_user_is_empty',
       count(*) = 0
from public.user_settings
where user_id = '11111111-1111-1111-1111-111111111111';

select 'favourites_cross_user_is_empty',
       count(*) = 0
from public.favourites
where user_id = '11111111-1111-1111-1111-111111111111';

select 'notifications_cross_user_is_empty',
       count(*) = 0
from public.notifications
where user_id = '11111111-1111-1111-1111-111111111111';
