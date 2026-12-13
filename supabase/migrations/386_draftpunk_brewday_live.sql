-- Brew day shared across devices (Nick, Dec 13 2026: the iPad's mash timer ran while the phone still said Start):
-- where the day stands (step, done, timers) is written to dp_brews.measured.day.live by itself, so nothing else in
-- measured is overwritten. Runs as the caller: the brew's own RLS decides who may write.
create or replace function dp_set_day_live(brew uuid, live jsonb)
returns void language sql security invoker as $$
  update dp_brews
     set measured = coalesce(measured, '{}'::jsonb)
       || jsonb_build_object('day', coalesce(measured->'day', '{}'::jsonb) || jsonb_build_object('live', live))
   where id = brew
     and coalesce((measured->'day'->'live'->>'at')::bigint, 0) <= coalesce((live->>'at')::bigint, 0);
$$;
grant execute on function dp_set_day_live(uuid, jsonb) to authenticated;
