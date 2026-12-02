-- Films used, by print (Nick, Dec 2 2026: "Jose has been using some of our separations, and a lot of them he's been making
-- manually… we got to know where it came from… if we go to reorder, we would know exactly what we did"). A films record
-- no longer needs a separation: Jose marks any print (Films tool) as our separations, his own film (with where it is) or a
-- reprint of an old film (from which job). Kept by the order's print and its logo, so a reorder finds last time's films.
alter table sep_films alter column separation_id drop not null;
alter table sep_films add column if not exists imprint_id text, add column if not exists design_id uuid, add column if not exists location text not null default '', add column if not exists from_order int;
update sep_films f set imprint_id = s.imprint_id, design_id = s.design_id, location = coalesce(s.location, '') from separations s where s.id = f.separation_id and f.imprint_id is null;
create index if not exists sep_films_print on sep_films (order_id, imprint_id);
create index if not exists sep_films_design on sep_films (design_id, created_at desc) where used;
