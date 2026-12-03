-- The DST Finder: the stitch files kept from Printavo jobs (archived_orders.files, their real names in printavo_file_names)
create or replace function stitch_printavo_files()
returns table (order_id uuid, visual_id text, customer_id uuid, order_date date, path text, filename text, size bigint)
language sql stable security definer set search_path = public as $$
  with f as (
    select a.id, a.visual_id::text visual_id, a.customer_id, a.order_date::date order_date, k.key url, k.value path
    from archived_orders a, jsonb_each_text(coalesce(a.files, '{}'::jsonb)) k where a.removed_at is null
  )
  select f.id, f.visual_id, f.customer_id, f.order_date, f.path, p.filename, p.size::bigint
  from f join printavo_file_names p on p.handle = substring(f.url from 'filepicker\.io/([A-Za-z0-9]{15,})')
  where lower(p.filename) ~ '\.(dst|emb)$';
$$;
revoke all on function stitch_printavo_files() from public, anon, authenticated;
