-- press checks (Nick, Dec 8 2026: "a button on the order that says… need to send a photo for approval, press check… we can
-- forward it to the client"): an order marked for a press check holds its first shirt for the customer's OK; the photo goes
-- to them the way a sew-out does (sewouts.kind 'press'), and their answer lets the press run
alter table sewouts add column if not exists kind text not null default 'sewout';
alter table orders add column if not exists press_check boolean not null default false;
alter table orders add column if not exists press_check_note text;
alter table first_shirt_checks add column if not exists sewout_id uuid;
alter table first_shirt_checks drop constraint if exists first_shirt_checks_status_check;
alter table first_shirt_checks add constraint first_shirt_checks_status_check check (status in ('checking','more','ok','ask','customer','approved','held'));
