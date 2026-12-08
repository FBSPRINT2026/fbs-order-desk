-- First-shirt check (Nick, Dec 8 2026: "they should have taken a photo, and AI should generally examine the shirt and say,
-- is this approved… if not, send to someone for approval"): one row per photo of a print spot's first shirt on press.
create table if not exists first_shirt_checks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  location text not null,
  photo_path text not null,
  -- checking: the AI is looking · ok: the AI passed it · ask: waiting on a person · approved / held: a person decided
  status text not null default 'checking' check (status in ('checking','ok','ask','approved','held')),
  ai jsonb,
  thread jsonb not null default '[]'::jsonb,
  employee_id uuid,
  by_name text,
  press text,
  lang text default 'en',
  decided_by text,
  decided_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists first_shirt_checks_order on first_shirt_checks (order_id, location, created_at desc);
create index if not exists first_shirt_checks_status on first_shirt_checks (status, created_at desc);
alter table first_shirt_checks enable row level security;
