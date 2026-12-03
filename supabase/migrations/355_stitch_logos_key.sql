-- The DST Finder's logos: one per customer + name (key), with its file counts, newest date and whether a Printavo job sewed it
alter table stitch_logos add column if not exists key text;
alter table stitch_logos add column if not exists files jsonb not null default '{}'::jsonb;
alter table stitch_logos add column if not exists latest timestamptz;
alter table stitch_logos add column if not exists sewn boolean not null default false;
create unique index if not exists stitch_logos_key on stitch_logos(key);
alter table stitch_files add column if not exists pic_tries int not null default 0;
