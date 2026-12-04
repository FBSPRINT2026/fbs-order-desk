-- Watch everything, not only our own jobs' runs (Nick, Dec 4 2026: "You should be monitoring everything too, like the
-- backups. I couldn't believe that it stopped and you didn't tell me." The weekly Dropbox backup last finished Nov 13:
-- Vercel's scheduler had lost its CRON_SECRET, every call was turned away, and a turned-away call wasn't counted).
-- lib/jobRunner.ts now checks what each thing produces (the newest finished backup, the backup drive, the time clock,
-- label printers, mailboxes) and reads the database scheduler's own record through cron_health() below.

-- the database scheduler's last two hours, per job (cron's tables aren't reachable from the site otherwise)
create or replace function public.cron_health()
returns table (jobname text, active boolean, runs int, fails int, last_ok timestamptz, last_error text)
language sql security definer set search_path = public, cron as $$
  select j.jobname::text, j.active,
         count(d.runid) filter (where d.start_time > now() - interval '2 hours')::int,
         count(d.runid) filter (where d.start_time > now() - interval '2 hours' and d.status = 'failed')::int,
         max(d.end_time) filter (where d.status = 'succeeded'),
         (array_agg(left(d.return_message, 200) order by d.start_time desc) filter (where d.status = 'failed' and d.start_time > now() - interval '2 hours'))[1]
  from cron.job j left join cron.job_run_details d on d.jobid = j.jobid and d.start_time > now() - interval '2 days'
  group by j.jobname, j.active
$$;
revoke all on function public.cron_health() from public, anon, authenticated;
grant execute on function public.cron_health() to service_role;

-- the weekly backup can carry on (or start) any night, not only Sunday mornings on Vercel's scheduler: one round every
-- 15 minutes from 2 to 6 AM Central; it answers "nothing to do" when this week's is done
create or replace function public.backup_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t uuid;
begin
  select token into t from printavo_sync where id = 1;
  perform net.http_get(url := 'https://portal.fbsprint.com/api/cron/backup', headers := jsonb_build_object('x-sync-token', t::text), timeout_milliseconds := 300000);
end $$;
revoke all on function public.backup_tick() from public, anon, authenticated;
select cron.unschedule('backup-tick') where exists (select 1 from cron.job where jobname = 'backup-tick');
select cron.schedule('backup-tick', '*/15 8-11 * * *', 'select public.backup_tick()');
