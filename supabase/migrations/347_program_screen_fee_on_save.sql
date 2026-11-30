-- A program's screen price is part of the order, whoever makes it (Nick, Nov 30 2026: Tiger Blue's #50130, #50131,
-- #50134, #40385 and #40382 were charged $20 a screen, not his $15). The price per screen (and "youth screens charged,
-- priced together") was only written onto a group by the order page's Program effect, so an order made by Create order,
-- a reorder or anything server-side that went to production before anyone opened it as a quote kept the price list's
-- screen fee everywhere the saved order is read (its invoice, the portal, QuickBooks). Now every save of an order on
-- Program fills in, on each group with a screen print, what the customer's rate card says and the group doesn't have
-- yet. A value already on a group (set by hand or by the page) is never changed.
create or replace function orders_program_rules() returns trigger language plpgsql as $$
declare card jsonb; fee numeric; yt boolean; ng jsonb := '[]'::jsonb; g jsonb; changed boolean := false;
begin
  if not coalesce(new.use_program, false) or new.customer_id is null or jsonb_typeof(new.groups) <> 'array' then return new; end if;
  select rate_card into card from programs where customer_id = new.customer_id order by created_at limit 1;
  if card is null then return new; end if;
  fee := nullif(card->>'screenFee', '')::numeric;
  yt := coalesce((card->>'youthTogether')::boolean, false);
  if fee is null and not yt then return new; end if;
  for g in select value from jsonb_array_elements(new.groups) loop
    if exists (select 1 from jsonb_array_elements(coalesce(g->'imprints', '[]'::jsonb)) i where coalesce(i->>'method', 'screen') = 'screen') then
      if fee is not null and (g->'screenFee') is null then g := g || jsonb_build_object('screenFee', fee); changed := true; end if;
      if yt and (g->'youthTogether') is null then g := g || jsonb_build_object('youthTogether', true); changed := true; end if;
    end if;
    ng := ng || jsonb_build_array(g);
  end loop;
  if changed then new.groups := ng; end if;
  return new;
end $$;

drop trigger if exists orders_program_rules on orders;
create trigger orders_program_rules before insert or update of groups, use_program on orders
  for each row execute function orders_program_rules();
