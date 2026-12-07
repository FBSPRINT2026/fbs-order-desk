-- DraftPunk's own Tilt calibration (Nick, Dec 6 2026: the Tilt app's calibration stays on the phone and the Pico sends raw
-- readings): known points per brewer and Tilt color, applied as readings come in; the raw reading is kept beside it.
alter table public.dp_readings add column if not exists raw_sg numeric;
create table if not exists public.dp_tilt_cal (
  owner_id uuid not null,
  color text not null,
  points jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner_id, color)
);
alter table public.dp_tilt_cal enable row level security;
create policy dp_tilt_cal_own on public.dp_tilt_cal for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
