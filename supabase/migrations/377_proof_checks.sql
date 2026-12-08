-- the check on Send (Nick, Dec 8 2026: "one last check independent AI check… runs quickly when we click send to customer…
-- from there out the proof is the bible"): each run, what it found, and the reason when it was sent anyway
create table if not exists proof_checks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  result jsonb,
  ok boolean,
  by_email text,
  override_reason text,
  created_at timestamptz not null default now()
);
create index if not exists proof_checks_order on proof_checks (order_id, created_at desc);
alter table proof_checks enable row level security;
-- the logos on a checked first shirt, so a reorder of the same logo compares to it ("match last time")
alter table first_shirt_checks add column if not exists design_ids text[] not null default '{}';
create index if not exists first_shirt_checks_designs on first_shirt_checks using gin (design_ids);
