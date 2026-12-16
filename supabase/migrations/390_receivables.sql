-- Receivables (Nick, Dec 14 2026: "under sales… an accounts receivable… separated by Amanda and me… who's past due,
-- like… QuickBooks, then a tool… that checks and says… your invoices are finalized… these are good to send a statement
-- or send individual invoices"). Sales → Receivables (app/shop/receivables, lib/receivables.ts).

-- the last check of each customer's open invoices: when, by whom, what it found (ready / fix / call / clear)
create table if not exists public.ar_checks (
  customer_id uuid primary key references public.customers(id) on delete cascade,
  checked_at timestamptz not null default now(),
  checked_by text not null default '',
  verdict text not null default 'ready' check (verdict in ('ready', 'fix', 'call', 'clear')),
  found jsonb not null default '[]'::jsonb
);
alter table public.ar_checks enable row level security;
drop policy if exists ar_checks_staff on public.ar_checks;
create policy ar_checks_staff on public.ar_checks for all using ((select public.is_staff())) with check ((select public.is_staff()));

-- what staff said is fine as it is ("No charge for shipping", "QuickBooks is right"): one order, or every order of the
-- customer when order_id is empty (learned: the check stops asking about it)
create table if not exists public.ar_ok (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  kind text not null,
  note text not null default '',
  ok_by text not null default '',
  ok_at timestamptz not null default now()
);
create index if not exists ar_ok_customer on public.ar_ok (customer_id);
alter table public.ar_ok enable row level security;
drop policy if exists ar_ok_staff on public.ar_ok;
create policy ar_ok_staff on public.ar_ok for all using ((select public.is_staff())) with check ((select public.is_staff()));

-- how a customer likes to be billed, remembered from the last send: '' (not yet), 'statement' (all on one), 'each'
alter table public.customers add column if not exists bill_as text not null default '';

-- a bill or statement can list old (Printavo) invoices too: their archived_orders ids, for the reminder
alter table public.bills add column if not exists old_ids uuid[] not null default '{}';
