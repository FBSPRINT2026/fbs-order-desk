-- Every Tuya API call is counted by month, so DraftPunk can slow itself down long before the free plan's monthly quota runs
-- out (Nick, Jan 1 2027: "let's make sure we don't lose the tuya again"; it ran out Dec 21 2026).
create or replace function dp_tuya_count(p_month text) returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into dp_tuya_cache (key, value, updated_at) values ('calls:' || p_month, '1'::jsonb, now())
  on conflict (key) do update set value = to_jsonb(coalesce((dp_tuya_cache.value #>> '{}')::int, 0) + 1), updated_at = now()
  returning (value #>> '{}')::int into n;
  return n;
end $$;
revoke all on function dp_tuya_count(text) from public, anon, authenticated;
