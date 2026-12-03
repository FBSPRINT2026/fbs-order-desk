-- Box Label: every custom label printed, so Outbound's Box labels panel lists the 10 most recent to reprint (Nick, Dec 3 2026).
-- Read and written only through server actions (staff): RLS on, no policies.
create table if not exists public.box_label_prints (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  spec jsonb not null,
  count int not null default 1,
  numbered boolean not null default false,
  printed_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists box_label_prints_at on public.box_label_prints (created_at desc);
alter table public.box_label_prints enable row level security;
