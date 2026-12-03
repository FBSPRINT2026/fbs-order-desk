-- The DST Finder (Nick, Dec 3 2026): every stitch file we have (Dropbox's FBS Embroidery Folder, the files kept from
-- Printavo, the portal's logos, later email), cataloged once per file (the same bytes = one row, its other places listed),
-- each with what it sews (size, stitches, colors), its customer (known or a guess from its folder), a picture and what the
-- AI sees in it, grouped into logos (an EMB, its DST versions and the PDF visual).
create table if not exists stitch_logos (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  customer_id uuid references customers(id) on delete set null,
  customer_guess text not null default '',
  pic_path text,
  ai jsonb,
  ai_text text not null default '',
  design_id uuid references designs(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists stitch_files (
  id uuid primary key default gen_random_uuid(),
  source text not null,            -- dropbox | printavo | portal | email
  ref text not null,               -- the source's own id (Dropbox file id, a storage path, …)
  path text not null default '',   -- where it is, as a person reads it
  name text not null,
  ext text not null,               -- dst | emb | pdf
  stem text not null default '',   -- the name without version / size words, for matching DST / EMB / PDF together
  folder text not null default '',
  size bigint,
  hash text,                       -- Dropbox's content hash, or sha256 of the bytes
  modified timestamptz,
  customer_id uuid references customers(id) on delete set null,
  customer_guess text not null default '',
  job text not null default '',    -- a job it came from (Printavo #, portal order)
  info jsonb,                      -- stitches, colors, stops, wIn, hIn, title, threads
  pic_path text,                   -- its picture in storage (proofs bucket)
  pic_from text,                   -- emb | dst | pdf
  ai jsonb,
  ai_text text not null default '',
  dupe_of uuid references stitch_files(id) on delete set null,
  places jsonb not null default '[]'::jsonb,   -- the other places the same bytes were found
  logo_id uuid references stitch_logos(id) on delete set null,
  status text not null default 'new',          -- new | read | pictured | described | error
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, ref)
);
create index if not exists stitch_files_hash on stitch_files(hash);
create index if not exists stitch_files_status on stitch_files(status);
create index if not exists stitch_files_logo on stitch_files(logo_id);
create index if not exists stitch_files_customer on stitch_files(customer_id);
create index if not exists stitch_files_stem on stitch_files(stem);
create table if not exists stitch_scan (
  id int primary key default 1,
  cursor text,
  root text not null default '/FBS Embroidery Folder',
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into stitch_scan (id) values (1) on conflict do nothing;
alter table stitch_files enable row level security;
alter table stitch_logos enable row level security;
alter table stitch_scan enable row level security;
