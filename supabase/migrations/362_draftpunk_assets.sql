-- DraftPunk's own pictures (the club's app icon and logos): kept here, never in the public code (Nick, Dec 3 2026).
create table if not exists dp_assets (
  key text primary key,
  mime text not null default 'image/png',
  data text not null,           -- base64
  updated_at timestamptz not null default now()
);
alter table dp_assets enable row level security;
-- read only through the server (app/draftpunk-icon); no browser policies
