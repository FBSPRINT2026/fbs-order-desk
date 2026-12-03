-- Box Label (Shop Tools): saved custom labels, "The Bar" and the like (Nick, Dec 3 2026), shared by the whole shop.
-- Read and written only through the page's server actions (staff), so no policies: RLS on, nothing open.
create table if not exists public.box_label_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  spec jsonb not null,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists box_label_templates_name on public.box_label_templates (lower(name));
alter table public.box_label_templates enable row level security;
