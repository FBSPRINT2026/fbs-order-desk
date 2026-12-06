-- DraftPunk brew-day timer alerts on the phone, even outside the app (Nick, Dec 6 2026: "I was just on Amazon and I lost
-- track of time"): each running timer and boil addition is saved with when it ends; once a minute the database looks
-- for any due and, only then, has the server push them to the brewer's phones (the push_subs of their email).
create table if not exists public.dp_timer_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  email text not null,
  brew_id uuid not null,
  key text not null,
  fire_at timestamptz not null,
  title text not null,
  body text not null default '',
  url text not null default '',
  sent_at timestamptz,
  result text,
  created_at timestamptz not null default now(),
  unique (brew_id, key)
);
create index if not exists dp_timer_alerts_due on public.dp_timer_alerts (fire_at) where sent_at is null;
alter table public.dp_timer_alerts enable row level security;

create or replace function public.dp_timer_tick() returns void language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare t uuid;
begin
  if not exists (select 1 from dp_timer_alerts where sent_at is null and fire_at <= now() + interval '20 seconds') then return; end if;
  select token into t from printavo_sync where id = 1;
  perform net.http_get(url := 'https://portal.fbsprint.com/api/draftpunk/timers', headers := jsonb_build_object('x-sync-token', t::text), timeout_milliseconds := 30000);
end $$;
select cron.schedule('dp-timer-tick', '* * * * *', 'select public.dp_timer_tick()');
