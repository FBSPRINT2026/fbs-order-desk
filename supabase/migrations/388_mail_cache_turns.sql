-- Mail cache folders take turns (Dec 14 2026): Nick's INBOX/Archive (577,000 emails) couldn't finish its 45-day search
-- inside a run, never counted as checked, was tried first every run and cut the connection, so no other folder was kept
-- current for 3 days (his Amazon gloves email in @SaneReceipts was missed). tried_at: when a folder was last tried
-- (the turn order); huge: over 20,000 emails (quick looks for new mail in the 2-minute run); full_at: its last full
-- 45-day check (done by the slow lane, /api/mail/bodies, at most hourly).
alter table public.mail_cache_state
  add column if not exists tried_at timestamptz,
  add column if not exists huge boolean not null default false,
  add column if not exists full_at timestamptz;
update public.mail_cache_state set full_at = checked_at where full_at is null;
