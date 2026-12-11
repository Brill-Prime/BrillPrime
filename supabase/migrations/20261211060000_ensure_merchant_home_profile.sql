create or replace function public.ensure_merchant_home_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'merchant' then
    insert into public.merchants (user_id, name, phone)
    values (
      new.id,
      coalesce(nullif(btrim(new.full_name), ''), 'New merchant'),
      nullif(btrim(new.phone), '')
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.ensure_merchant_home_profile() from public, anon, authenticated;

drop trigger if exists profiles_ensure_merchant_home_profile on public.profiles;
create trigger profiles_ensure_merchant_home_profile
  after insert or update of role on public.profiles
  for each row execute function public.ensure_merchant_home_profile();

insert into public.merchants (user_id, name, phone)
select
  p.id,
  coalesce(nullif(btrim(p.full_name), ''), 'New merchant'),
  nullif(btrim(p.phone), '')
from public.profiles as p
where p.role = 'merchant'
on conflict (user_id) do nothing;
