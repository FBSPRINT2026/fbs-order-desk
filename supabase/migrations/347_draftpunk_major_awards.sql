-- DraftPunk trophy case (Nick, Dec 3 2026): the major awards (the Ninkasi, Best of Show, Homebrewer and Team of the
-- Year) shown big on the left, everything else (the Bluebonnet first-place steins) in a grid beside them
alter table dp_awards add column if not exists major boolean not null default false;
update dp_awards set major = true where place = 'ninkasi';
