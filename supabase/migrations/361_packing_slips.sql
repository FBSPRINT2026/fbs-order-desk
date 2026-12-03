-- Packing slips (Amanda, Dec 3 2026): Production ▾ → Packing slip. What went in the boxes for one shipment of an order,
-- row by row and size by size (it can differ from the order: misprints, extras, pieces to follow), the boxes, why it
-- differs, and what happens to what didn't ship. A printed slip counts as shipped; the next slip starts from what's left.
-- Read and written only through server actions (staff): RLS on, no policies.
create table if not exists public.packing_slips (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  n int not null default 1,
  rows jsonb not null default '{}'::jsonb,
  boxes int,
  why text not null default '',
  rest text not null default 'follow' check (rest in ('follow','wont','note')),
  status text not null default 'draft' check (status in ('draft','printed')),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  printed_at timestamptz
);
create index if not exists packing_slips_order on public.packing_slips (order_id, n);
alter table public.packing_slips enable row level security;
