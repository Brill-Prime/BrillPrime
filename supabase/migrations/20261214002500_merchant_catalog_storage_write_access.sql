revoke insert on public.products from public, anon, authenticated;
grant insert (
  merchant_id,
  name,
  description,
  category,
  unit,
  price,
  stock_quantity,
  image_url,
  is_available
) on public.products to authenticated;

drop policy if exists products_insert_owned_by_approved_merchant on public.products;
create policy products_insert_owned_by_approved_merchant
  on public.products for insert to authenticated
  with check (
    exists (
      select 1
      from public.merchants m
      where m.id = products.merchant_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and public.is_approved_merchant(m.user_id)
    )
  );

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists product_images_insert_approved_merchant on storage.objects;
create policy product_images_insert_approved_merchant
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.merchants m
      where m.user_id = (select auth.uid())
        and m.status = 'active'
        and public.is_approved_merchant(m.user_id)
    )
  );

drop policy if exists product_images_delete_approved_merchant on storage.objects;
create policy product_images_delete_approved_merchant
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.merchants m
      where m.user_id = (select auth.uid())
        and m.status = 'active'
        and public.is_approved_merchant(m.user_id)
    )
  );
