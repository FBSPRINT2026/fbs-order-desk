-- The daily A/R report (Dec 7 2026, Nick: "send Amanda and Claudia the AR report every day after we sync"): workday
-- mornings at 9:30 Central (15:30 UTC in winter, 14:30 UTC would be summer), after the 7:00 bank recap.
create or replace function public.ar_report_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t uuid;
begin
  select token into t from printavo_sync where id = 1;
  perform net.http_get(url := 'https://portal.fbsprint.com/api/cron/ar-report', headers := jsonb_build_object('x-sync-token', t::text), timeout_milliseconds := 60000);
end $$;
revoke all on function public.ar_report_tick() from public, anon, authenticated;
select cron.unschedule('ar-report-tick') where exists (select 1 from cron.job where jobname = 'ar-report-tick');
select cron.schedule('ar-report-tick', '30 15 * * 1-5', 'select public.ar_report_tick()');
