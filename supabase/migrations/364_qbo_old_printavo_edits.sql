-- An older Printavo job (below #40000) made editable here carries Printavo's id, and the QuickBooks sync already treats
-- it like a 40,000 (lib/qbo/push.ts editedOld: Printavo's QuickBooks invoice found by its number and brought to ours).
-- But this trigger only queued #40000 and up, so those edits never reached QuickBooks (Nick, Dec 4 2026: The Bar's
-- #34392 was $8,513.70 here and $0.00 in QuickBooks). Now any order the sync handles is queued when it changes.
create or replace function public.qbo_orders_trg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare from_n integer;
begin
  begin
    select adopt_from_number into from_n from qbo_settings where id = 1;
    from_n := coalesce(from_n, 40000);
    if tg_op = 'DELETE' then
      if old.number >= from_n then perform qbo_enqueue('invoice', old.id::text, 'void', 'deleted'); end if;
      return old;
    end if;
    if new.number >= from_n or new.printavo_id is not null then perform qbo_enqueue('invoice', new.id::text, 'upsert', lower(tg_op)); end if;
  exception when others then raise warning 'qbo_orders_trg: %', sqlerrm;
  end;
  return new;
end $function$;

-- the older Printavo jobs already edited here go to QuickBooks once
select qbo_enqueue('invoice', id::text, 'upsert', 'older Printavo job edited here')
from public.orders where number < 40000 and printavo_id is not null and discarded_at is null;
