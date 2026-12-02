-- Who's working a goods issue (Nick, Dec 1 2026: "we're working it, customer's working it"): 'us' or 'customer'.
-- Empty: worked out (told a customer whose goods they are → customer; otherwise us).
alter table goods_issues add column if not exists ball text;
