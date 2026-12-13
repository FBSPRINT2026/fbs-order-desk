-- DraftPunk share links (Nick, Dec 12 2026: "a tool that will cross over between my two chats… to know the calories"):
-- a private, unguessable link that shows a brewer's beers to someone (or something, his health chat) not signed in.
-- Read only through the server with the admin client; nothing here is readable from a browser.
create table if not exists dp_shares (
  token text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'nutrition' check (kind in ('nutrition')),
  created_at timestamptz not null default now()
);
create index if not exists dp_shares_owner on dp_shares (owner_id, kind);
alter table dp_shares enable row level security;
