-- A keezer (the serving freezer with the taps) is a chamber of its own kind: its Inkbird is read and set like the
-- others, and the dashboard shows it on the On tap card, never as a fermenting chamber (Nick, Dec 3 2026: DP Keezer).
alter table dp_chambers drop constraint if exists dp_chambers_kind_check;
alter table dp_chambers add constraint dp_chambers_kind_check check (kind in ('upright', 'chest', 'keezer'));
