-- Inbound box labels (Dec 7 2026, Nick: "when the truck comes in we take each box and put a little label on each box that
-- puts it towards a job"). One row per box labeled for a job, numbered as the boxes come in (1, 2, 3 today; 4, 5 when
-- more come later), so the next number is always max + 1 and a reprint never takes a new one.
create table if not exists public.inbound_boxes (
  id uuid primary key default gen_random_uuid(),
  number text not null,
  order_id uuid references public.orders(id) on delete cascade,
  archived_order_id text,
  box_no int not null,
  day date not null default (now() at time zone 'America/Chicago')::date,
  printed_at timestamptz not null default now(),
  printed_by text,
  unique (number, box_no)
);
create index if not exists inbound_boxes_number on public.inbound_boxes (number);
alter table public.inbound_boxes enable row level security;
drop policy if exists inbound_boxes_staff on public.inbound_boxes;
create policy inbound_boxes_staff on public.inbound_boxes for select to authenticated using (public.is_staff());
