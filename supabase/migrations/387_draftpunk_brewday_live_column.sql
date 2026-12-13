-- Brew day shared across devices, in a column of its own (Nick, Dec 13 2026: the iPad and phone weren't on the same
-- step). In measured.day.live it was wiped by every write of the brew's record (a log line written at the same moment
-- as a step change), so the day never reached the other device. Nothing else writes day_live.
alter table dp_brews add column if not exists day_live jsonb;
create or replace function dp_set_day_live(brew uuid, live jsonb)
returns void language sql security invoker as $$
  update dp_brews set day_live = live
   where id = brew
     and coalesce((day_live->>'at')::bigint, 0) <= coalesce((live->>'at')::bigint, 0);
$$;
grant execute on function dp_set_day_live(uuid, jsonb) to authenticated;
