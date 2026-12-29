-- Setup waived on an order covers PMS matching and color changes too when waive_extras is set; a customer who is never
-- charged setup (customers.no_setup) gets both on every new order (Amanda, Dec 29 2026, The--Bar: samples are already done)
alter table public.orders add column if not exists waive_extras boolean not null default false;
alter table public.customers add column if not exists no_setup boolean not null default false;
create or replace function public.orders_customer_no_setup() returns trigger language plpgsql as $$
begin
  if new.customer_id is not null and exists (select 1 from public.customers c where c.id = new.customer_id and c.no_setup) then
    new.waive_setup := true; new.waive_extras := true;
  end if;
  return new;
end $$;
drop trigger if exists orders_customer_no_setup on public.orders;
create trigger orders_customer_no_setup before insert on public.orders for each row execute function public.orders_customer_no_setup();
create or replace function public.orders_customer_no_setup_upd() returns trigger language plpgsql as $$
begin
  if new.customer_id is distinct from old.customer_id and new.customer_id is not null and exists (select 1 from public.customers c where c.id = new.customer_id and c.no_setup) then
    new.waive_setup := true; new.waive_extras := true;
  end if;
  return new;
end $$;
drop trigger if exists orders_customer_no_setup_upd on public.orders;
create trigger orders_customer_no_setup_upd before update of customer_id on public.orders for each row execute function public.orders_customer_no_setup_upd();
update public.customers set no_setup = true where id = '8ac1f5d4-f109-431b-9b5f-298a9cf10c30';
