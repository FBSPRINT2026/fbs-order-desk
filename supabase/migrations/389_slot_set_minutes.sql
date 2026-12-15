-- a run time set by hand on a booking (Amanda, Dec 15 2026, #50257): wins over the figured run time
alter table production_slots add column if not exists set_minutes integer;
