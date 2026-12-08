-- texts the shop's Mac mini sends through Messages (public/texts/sync.sh step 0; Nick, Dec 8 2026): first shirts waiting
-- on Jose, Nick or Amanda more than 2 minutes. ref makes each text once (firstshirt:<check id>:<phone>)
create table if not exists text_outbox (
  id uuid primary key default gen_random_uuid(),
  to_handle text not null,
  body text not null,
  ref text,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  tries int not null default 0,
  error text,
  device_id uuid,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists text_outbox_status on text_outbox (status, created_at);
create unique index if not exists text_outbox_ref on text_outbox (ref) where ref is not null;
alter table text_outbox enable row level security;
