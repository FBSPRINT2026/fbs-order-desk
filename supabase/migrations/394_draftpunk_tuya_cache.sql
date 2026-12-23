-- The Tuya cloud's free plan counts every API call and stops for the rest of the month once its quota is used (Nick's
-- Inkbirds went dark Dec 21 2026: "IoT Core trial quota is exhausted"). Kept here so they're asked once, not every run:
-- each controller's specification (never changes) and the sign-in token (good for about two hours).
create table if not exists dp_tuya_cache (
  key text primary key,
  value jsonb not null,
  until timestamptz,
  updated_at timestamptz not null default now()
);
alter table dp_tuya_cache enable row level security;
