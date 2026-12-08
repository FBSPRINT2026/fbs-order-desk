-- the first-shirt check can ask for close-ups (Nick, Dec 8 2026: "take a close up of this logo… I can't make it out"):
-- each close-up the operator sends is kept with what it was asked for; "more" = waiting on those photos from the press
alter table first_shirt_checks add column if not exists closeups jsonb not null default '[]'::jsonb;
alter table first_shirt_checks drop constraint if exists first_shirt_checks_status_check;
alter table first_shirt_checks add constraint first_shirt_checks_status_check check (status in ('checking','more','ok','ask','approved','held'));
