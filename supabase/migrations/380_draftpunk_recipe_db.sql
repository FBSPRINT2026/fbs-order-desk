-- Recipe database (Nick, Dec 8 2026): other brewers' recipes to learn from and compare against (NHC award winners by
-- year, 2012 on), kept apart from My recipes and the BeerSmith library; shown on the Workshop. Each is the recipe in
-- DraftPunk's shape (data) with its medal facts in data.award.
create table if not exists dp_refs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  collection text not null default 'NHC',
  year int,
  name text not null,
  style_id text,
  medal text,
  data jsonb not null,
  calc jsonb,
  created_at timestamptz not null default now()
);
create index if not exists dp_refs_owner on dp_refs (owner_id, collection, year);
alter table dp_refs enable row level security;
drop policy if exists dp_refs_own on dp_refs;
create policy dp_refs_own on dp_refs for all using (owner_id = auth.uid()) with check (owner_id = auth.uid() and dp_is_brewer());

insert into dp_refs (owner_id, collection, year, name, style_id, medal, data, calc)
select owner_id, 'NHC', (data->'award'->>'year')::int, name, data->>'styleId', data->'award'->>'medal', data, calc
from dp_archive where folder like 'Award winners%'
  and not exists (select 1 from dp_refs r where r.owner_id = dp_archive.owner_id and r.name = dp_archive.name);
