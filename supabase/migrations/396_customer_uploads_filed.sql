-- A customer's own uploads are on the order's files from the moment the order is sent (Nick, Dec 29 2026: Cedar's
-- cart orders). Until now a file a customer uploaded in the portal (a cart PDF, their mockup, their tag art) lived only
-- inside the order's groups, and reached the order's files when staff opened the order page. Anything that rewrote the
-- groups first (a cart entered "from the cart notes", the order helper, a script) dropped it for good: 18 Cedar carts
-- lost their cart PDF between Dec 8 and Dec 21. Now every customer upload in the groups (mockups/<customer>/own-…,
-- requests/<customer>/…) is filed on art_files whenever a sent order's groups are written, from the old groups too, so
-- no later rewrite can lose one.

create or replace function file_customer_uploads(p_order uuid, p_customer uuid, p_groups jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  r record;
begin
  if p_groups is null or jsonb_typeof(p_groups) <> 'array' or p_customer is null then return 0; end if;
  for r in
    select distinct on (f.path) f.path, f.name from (
      select m->>'path' as path, coalesce(nullif(m->>'name', ''), '') as name
        from jsonb_array_elements(p_groups) g, jsonb_array_elements(coalesce(g->'customerMockups', '[]'::jsonb)) m
      union all
      select g->'tagArt'->>'path', coalesce(nullif(g->'tagArt'->>'name', ''), 'Tag art')
        from jsonb_array_elements(p_groups) g where jsonb_typeof(g->'tagArt') = 'object'
    ) f
    where f.path is not null
      and (f.path like 'mockups/' || p_customer::text || '/own-%' or f.path like 'requests/' || p_customer::text || '/%')
  loop
    if not exists (select 1 from art_files a where a.order_id = p_order and a.file_path = r.path) then
      insert into art_files (order_id, name, file_path, file_type, category, note)
      values (p_order,
        coalesce(nullif(r.name, ''), regexp_replace(regexp_replace(r.path, '^.*/', ''), '^(own-[0-9]+-[0-9a-f]+-|[0-9a-f]{8}-)', '')),
        r.path,
        case when r.path ~* '\.png$' then 'image/png' when r.path ~* '\.jpe?g$' then 'image/jpeg'
             when r.path ~* '\.webp$' then 'image/webp' when r.path ~* '\.(pdf|ai)$' then 'application/pdf' else '' end,
        null, 'Sent by the customer in the portal.');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function orders_file_customer_uploads() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.submitted_at is null then return new; end if;
  perform file_customer_uploads(new.id, new.customer_id, new.groups);
  if tg_op = 'UPDATE' then perform file_customer_uploads(new.id, new.customer_id, old.groups); end if;
  return new;
end $$;

drop trigger if exists orders_file_customer_uploads on orders;
create trigger orders_file_customer_uploads after insert or update of groups, submitted_at on orders
  for each row execute function orders_file_customer_uploads();

-- every sent order's uploads still in its groups, filed now
select file_customer_uploads(id, customer_id, groups) from orders where submitted_at is not null and groups::text like '%"customerMockups"%';
