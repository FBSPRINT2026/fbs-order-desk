-- applied by hand Dec 3 2026: see storage_leftovers in the database (old mockup pictures nothing uses; app/api/storage-cleanup)
create or replace function public.storage_leftovers(lim int default 1000)
returns table(name text, sz bigint) language sql security definer set search_path = public, storage as $$
  with src as (
    select groups::text t from orders
    union all select coalesce(snapshot::text,'') || ' ' || coalesce(file_path,'') from mockups
      where archived_at is null or proof_id is not null or starred or id in (select mockup_id from proofs where mockup_id is not null)
    union all select coalesce(file_path,'') from proofs
  ), refs as (
    select distinct regexp_replace(m[1], '-thumb\.png$', '.png') p from src, regexp_matches(src.t, '([0-9a-f-]{36}/mockup-[0-9]+-[A-Za-z0-9]+(?:-thumb)?\.png)', 'g') m
    union select distinct m[1] from src, regexp_matches(src.t, '(shown/[^"\\ ]+\.(?:png|jpe?g|webp))', 'g') m
  )
  select o.name, (o.metadata->>'size')::bigint
  from storage.objects o
  where o.bucket_id = 'proofs' and o.created_at < now() - interval '1 hour'
    and (o.name ~ '^[0-9a-f-]{36}/mockup-[0-9]+-[A-Za-z0-9]+(-thumb)?\.png$' or o.name like 'shown/%')
    and regexp_replace(o.name, '-thumb\.png$', '.png') not in (select p from refs where p is not null)
  order by o.name
  limit lim
$$;
revoke all on function public.storage_leftovers(int) from public, anon, authenticated;
