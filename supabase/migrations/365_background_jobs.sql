-- Background jobs report in (Nick, Dec 4 2026: the DST Finder's catalog sat stuck for a day and he found it, not us:
-- "you should have told me that the DST checker wasn't working, not the other way around"). Every background job's run
-- is written down as it starts and as it ends (lib/jobRunner.ts); a run that never ends was cut off at the server's
-- limit. Every 15 minutes the health check (/api/jobs/health) reads them and each job's own backlog, keeps one line per
-- job in job_health, and puts a to-do on the owner's My Day while a job is stuck, failing, cut off or silent; the to-do
-- closes itself when the job is healthy again. Settings → Background jobs shows it all.
create table if not exists public.job_runs (
  id bigserial primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  status int,
  ms int,
  moved int,
  waiting int,
  note text,
  error text
);
create index if not exists job_runs_job on public.job_runs (job, started_at desc);
alter table public.job_runs enable row level security;
drop policy if exists job_runs_staff_read on public.job_runs;
create policy job_runs_staff_read on public.job_runs for select using (public.is_staff());

create table if not exists public.job_health (
  job text primary key,
  state text not null default 'ok',     -- ok | stuck | failing | cut_off | silent
  why text,
  since timestamptz,
  task_id uuid,
  checked_at timestamptz,
  last_run timestamptz,
  last_ok timestamptz,
  waiting int,
  moved_hour int
);
alter table public.job_health enable row level security;
drop policy if exists job_health_staff_read on public.job_health;
create policy job_health_staff_read on public.job_health for select using (public.is_staff());

-- the health check, every 15 minutes
create or replace function public.job_health_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t uuid;
begin
  select token into t from printavo_sync where id = 1;
  perform net.http_get(url := 'https://portal.fbsprint.com/api/jobs/health', headers := jsonb_build_object('x-sync-token', t::text), timeout_milliseconds := 120000);
end $$;
revoke all on function public.job_health_tick() from public, anon, authenticated;
select cron.unschedule('job-health') where exists (select 1 from cron.job where jobname = 'job-health');
select cron.schedule('job-health', '7-59/15 * * * *', 'select public.job_health_tick()');
