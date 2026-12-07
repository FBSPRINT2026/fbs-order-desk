-- Which home-screen app a phone turned alerts on from (Nick, Dec 7 2026: shop alerts were showing up as Draft Punk
-- notifications). The portal's shop alerts go only to 'portal' subscriptions, Draft Punk's timers and alarms only to
-- 'draftpunk' ones.
alter table push_subs add column if not exists app text not null default 'portal';
update push_subs set app = 'draftpunk' where device ilike '%draft punk%';
