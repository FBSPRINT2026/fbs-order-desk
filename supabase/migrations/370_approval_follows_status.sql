-- An order's approval stamp follows its status (Dec 7 2026, Nick: "they go to look at an embroidery order and it's already
-- approved", #50309 / #50232). approved_at / approved_name were set once and never taken back: an order moved back to a
-- quote (or a request) still read "Approved by …" in the portal, the order page and the Job Center. Every way an order's
-- status changes goes through the database, so the rule lives here, once: going back before approval clears the stamp
-- (the order_events log keeps the history). Moving forward again sets it the usual way.
create or replace function public.orders_approval_follows_status() returns trigger
language plpgsql as $$
begin
  if new.status in ('request', 'quote', 'quote_sent')
     and old.status is distinct from new.status
     and new.approved_at is not null
     and new.approved_at is not distinct from old.approved_at then
    new.approved_at := null;
    new.approved_name := null;
  end if;
  return new;
end $$;

drop trigger if exists orders_approval_follows_status on public.orders;
create trigger orders_approval_follows_status before update of status on public.orders
  for each row execute function public.orders_approval_follows_status();

-- the ones already stuck (open quotes still stamped approved)
update public.orders set approved_at = null, approved_name = null
where status in ('request', 'quote', 'quote_sent') and approved_at is not null and declined_at is null and discarded_at is null;
