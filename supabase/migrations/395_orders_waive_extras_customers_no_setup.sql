-- Setup waived on an order covers PMS matching and color changes too when waive_extras is set (Amanda, Dec 29 2026,
-- The--Bar #50482). Set on that one order only; no customer-wide rule (Amanda: "only asking you to make this change on
-- this order"). The customers.no_setup column and trigger added earlier the same day were dropped.
alter table public.orders add column if not exists waive_extras boolean not null default false;
