-- Easy pay link (Nick, Dec 16 2026: "send an easy pay link, where it's like multiple invoices and one payment request"):
-- one no-sign-in link that pays several of a customer's invoices together (new and old), and the statement's Pay All.
-- /pay/<id> shows them and pays them as one; it stops working after 30 days or once paid.
create table if not exists public.pay_links (
  id text primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_ids uuid[] not null default '{}',
  old_ids uuid[] not null default '{}',
  total numeric not null default 0,
  kind text not null default 'easy' check (kind in ('easy','statement')),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  paid_at timestamptz
);
create index if not exists pay_links_customer on public.pay_links (customer_id);
alter table public.pay_links enable row level security;
drop policy if exists pay_links_staff on public.pay_links;
create policy pay_links_staff on public.pay_links for all using ((select public.is_staff())) with check ((select public.is_staff()));
