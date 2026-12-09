-- DraftPunk Workshop style references (Nick, Dec 8 2026): what DraftPunk has looked up for a style, kept so it isn't
-- looked up twice: "brief" (what judges look for, Zymurgy articles) and "clone:<beer>" (a commercial example's
-- published numbers and clone recipes). Written by the server; read by any signed-in brewer.
create table if not exists dp_style_refs (
  style_id text not null,
  key text not null,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (style_id, key)
);
alter table dp_style_refs enable row level security;
drop policy if exists dp_style_refs_read on dp_style_refs;
create policy dp_style_refs_read on dp_style_refs for select to authenticated using (true);
