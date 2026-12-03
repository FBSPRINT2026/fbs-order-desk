-- applied Dec 3 2026 (Nick: "yes add"): the DST Finder's one-time catalog keeps itself going every 5 minutes if it
-- stalls, and the job removes itself once every file is read and every pictured logo described
create or replace function public.stitch_catalog_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t uuid; left_n int; undesc int; last_at timestamptz;
begin
  select count(*) into left_n from stitch_files where status = 'new';
  select count(*) into undesc from stitch_logos where pic_path is not null and ai is null;
  if left_n = 0 and undesc = 0 then
    perform cron.unschedule('stitch-catalog-tick');
    return;
  end if;
  select greatest((select max(updated_at) from stitch_files), (select max(updated_at) from stitch_logos)) into last_at;
  if last_at is not null and last_at > now() - interval '4 minutes' then return; end if;
  select token into t from printavo_sync where id = 1;
  perform net.http_get(url := 'https://portal.fbsprint.com/api/cron/stitch-catalog?chain=1', headers := jsonb_build_object('x-sync-token', t::text), timeout_milliseconds := 300000);
end $$;
revoke all on function public.stitch_catalog_tick() from public, anon, authenticated;
select cron.schedule('stitch-catalog-tick', '*/5 * * * *', 'select public.stitch_catalog_tick()');
