-- Embroidery Control (Nick, Dec 2 2026): Amanda's line-up for the embroidery floor and when each job is really needed.
-- emb_rank: the order Maria's list shows (lower first; null = after the ranked ones, by due date).
-- need_by: { day: YYYY-MM-DD, how: pickup | ship | deliver, time: "2:00 PM", note } set by Amanda.
alter table public.orders add column if not exists emb_rank integer;
alter table public.orders add column if not exists need_by jsonb;
create index if not exists orders_emb_rank_idx on public.orders (emb_rank) where emb_rank is not null;
