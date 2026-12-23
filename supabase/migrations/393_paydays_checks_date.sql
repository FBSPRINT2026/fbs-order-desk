-- Contractor checks dated before payday (Nick, Dec 23 2026: Christmas on payday; contractors' checks dated today, W-2
-- paychecks still dated Friday). Applied Dec 23 as paydays_checks_date.
alter table paydays add column if not exists checks_date date;
