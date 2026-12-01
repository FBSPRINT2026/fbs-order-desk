-- Messages sent to a customer from their page (Messages ▾: ask for a payment, check in, holiday check-in, follow up,
-- reorder reminder, tax forms, a blank message; Nick, Dec 1 2026). One row per send, shown as "Last sent" in the tool.
create table if not exists public.customer_sends (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  kind text not null,
  subject text not null default '',
  sent_to text[] not null default '{}',
  from_box text,
  reply_to text,
  order_ids uuid[] not null default '{}',
  sent_by text not null default '',
  sent_at timestamptz not null default now()
);
create index if not exists customer_sends_customer on public.customer_sends (customer_id, sent_at desc);
alter table public.customer_sends enable row level security;
