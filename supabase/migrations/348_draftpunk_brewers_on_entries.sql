-- DraftPunk competitions (Nick, Dec 3 2026: "if Jeff won them by himself, it's not part of [mine]"): each entry and award
-- says who brewed it, by the names the club uses (Nick, Jeff, Cameron); a brewer's own view counts what they brewed,
-- alone or with someone. A brewer's nickname is how the club writes their name.
alter table dp_entries add column if not exists brewers text[] not null default '{}';
alter table dp_awards add column if not exists brewers text[] not null default '{}';
alter table dp_brewers add column if not exists nickname text not null default '';
grant select (nickname) on dp_brewers to authenticated;
