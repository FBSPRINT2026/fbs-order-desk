-- DraftPunk dashboard (Nick, Dec 3 2026): each chamber has its usual fermenter (Fermzilla, Speidel, conical) drawn on
-- its card, and a set order (Chamber 1, Chamber 2, Chamber 3, Conical fridge). A brew can name its own fermenter.
alter table dp_chambers add column if not exists vessel text not null default 'fermzilla' check (vessel in ('fermzilla', 'speidel', 'conical'));
alter table dp_chambers add column if not exists sort int not null default 0;
-- the club's medal history came as a sheet with only the year of each competition (Nick, Dec 3 2026: "the awards up
-- until 2024"): an entry can carry just its year when the date isn't known
alter table dp_entries add column if not exists year int;
