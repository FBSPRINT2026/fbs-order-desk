-- Find a job (Goods & Receiving's third tab; Nick, Dec 8 2026): where the goods for a job not counted yet most likely are,
-- read from every source we have. One row per order: the evidence's fingerprint, the AI's read and what staff marked.
create table if not exists find_job_reads (
  order_id uuid primary key references orders(id) on delete cascade,
  sig text not null default '',
  read jsonb,
  evidence jsonb,
  read_at timestamptz,
  checked_at timestamptz,
  mark jsonb
);
alter table find_job_reads enable row level security;
