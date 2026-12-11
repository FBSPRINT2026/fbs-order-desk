-- DraftPunk: a chamber row can be a plain Smart Life / Tuya thermometer that only reports a temperature (Nick, Dec 10 2026)
alter table dp_chambers drop constraint if exists dp_chambers_kind_check;
alter table dp_chambers add constraint dp_chambers_kind_check check (kind in ('upright', 'chest', 'keezer', 'sensor'));
