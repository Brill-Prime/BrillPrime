create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  full_name_value text := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');
  phone_value text := nullif(btrim(new.raw_user_meta_data ->> 'phone'), '');
begin
  if char_length(full_name_value) > 100 then
    raise exception 'Full name must be 100 characters or fewer'
      using errcode = '22001';
  end if;

  if phone_value is not null and phone_value !~ '^[0-9]{10,11}$' then
    raise exception 'Phone number must contain 10 or 11 digits'
      using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name, phone)
  values (new.id, full_name_value, phone_value)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user()
  from public, anon, authenticated;
