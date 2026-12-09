-- DraftPunk's brewing knowledge base (Nick, Dec 9 2026: "Recipe formulation is the master… I can't have you forget
-- about it"; the Workshop assistant answered "no prior Märzen… from scratch" because it never saw it). The same files
-- kept in the claude.ai Project (claude/brewing-knowledge/*.md): recipe-formulation (master), process, water, yeast,
-- hops, and the recipes-by-style files. Notes from Nick's own books in our own words, so they live here, not in the
-- public repo. Read by the server (assistant prompts) and any signed-in brewer.
create table if not exists dp_knowledge (
  key text primary key,
  title text not null,
  body text not null,
  updated_at timestamptz not null default now()
);
alter table dp_knowledge enable row level security;
drop policy if exists dp_knowledge_read on dp_knowledge;
create policy dp_knowledge_read on dp_knowledge for select using (dp_is_brewer());
