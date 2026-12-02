-- Films tool answers (Nick, Dec 2 2026: "reset the memory so that he can go through and fill it out"). A print's answer on
-- the Films tool is a films record with films_at set; the Separations tab's Print Films tries and their checks stay as
-- they are but no longer count as an answer. Today's marks made while the tool was being tried are set aside (kept,
-- result 'reset', not used), and each print's newest good Print Films try is its used record again.
alter table sep_films add column if not exists films_at timestamptz;

update sep_films set used = false, result = 'reset'
 where created_at >= '2026-12-02' and checked_by = 'nicholas@fbsprint.com' and by = 'nicholas@fbsprint.com'
   and checked_at::date = '2026-12-02';

with keep as (
  select distinct on (order_id, imprint_id) id from sep_films f
   where result = 'ok' and order_id is not null and imprint_id is not null
     and not exists (select 1 from sep_films u where u.order_id = f.order_id and u.imprint_id = f.imprint_id and u.used)
   order by order_id, imprint_id, created_at desc)
update sep_films set used = true where id in (select id from keep);

create index if not exists sep_films_films_at on sep_films (order_id, imprint_id) where films_at is not null;
