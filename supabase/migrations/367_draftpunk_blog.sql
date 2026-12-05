-- DraftPunk's blog: what we brewed, what we learned, what's going on (Nick, Dec 4 2026: "just to keep track of what we
-- did and what's going on"). Any brewer writes; everyone in the club reads. A post can point at a brew day.
-- Taking a post down only hides it (removed_at); nothing is deleted.
create table if not exists dp_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  title text not null default '',
  body text not null default '',
  brew_id uuid references dp_brews(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists dp_posts_created on dp_posts (created_at desc) where removed_at is null;
alter table dp_posts enable row level security;
create policy dp_posts_read on dp_posts for select using (dp_is_brewer() and removed_at is null);
-- written by the server (addPost / editPost / removePost in app/draftpunk/actions.ts)
