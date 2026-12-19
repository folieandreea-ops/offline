-- Public ticketed events (no membership needed), first used for NYE 2026.
create table ticket_types (
  id          uuid primary key default gen_random_uuid(),
  event_slug  text not null,
  code        text not null,
  label_ro    text not null,
  price_bani  int  not null check (price_bani >= 0),   -- 0 = free entry, no payment
  capacity    int,                                     -- null = unlimited
  sales_until timestamptz,
  active      boolean not null default true,
  sort        int not null default 0,
  unique (event_slug, code)
);

create type ticket_status as enum ('awaiting_payment','paid','confirmed','cancelled','expired','refunded');

create table tickets (
  id                uuid primary key default gen_random_uuid(),
  ticket_type_id    uuid not null references ticket_types on delete restrict,
  full_name         text not null,
  email             text not null,
  phone             text not null,
  note              text,
  quantity          int not null default 1 check (quantity between 1 and 10),
  amount_bani       int not null,
  status            ticket_status not null,
  stripe_session_id text unique,
  hold_expires_at   timestamptz,
  privacy_at        timestamptz not null,
  refund_policy_ack boolean not null,
  checked_in_at     timestamptz,
  created_at        timestamptz not null default now()
);
create index on tickets (ticket_type_id, status);

alter table ticket_types enable row level security;
alter table tickets      enable row level security;
revoke all on table tickets from anon;
create policy ticket_types_public_read on ticket_types for select using (active);
create policy admin_all_ticket_types on ticket_types for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all_tickets on tickets for all to authenticated using (is_admin()) with check (is_admin());
grant select on ticket_types to anon, authenticated;

-- Atomic capacity check + insert; called only by the `ticket` Edge Function.
create or replace function public.reserve_ticket(
  p_type uuid, p_name text, p_email text, p_phone text, p_note text, p_qty int, p_hold_minutes int default 30)
returns tickets
language plpgsql security definer set search_path = public
as $$
declare
  t ticket_types;
  used int;
  result tickets;
begin
  select * into t from ticket_types where id = p_type for update;
  if not found or not t.active or (t.sales_until is not null and t.sales_until < now()) then
    raise exception 'sales_closed' using errcode = 'P0001';
  end if;
  if t.capacity is not null then
    select coalesce(sum(quantity), 0) into used from tickets
     where ticket_type_id = p_type
       and (status in ('paid','confirmed') or (status = 'awaiting_payment' and hold_expires_at > now()));
    if used + p_qty > t.capacity then
      raise exception 'sold_out' using errcode = 'P0001';
    end if;
  end if;
  insert into tickets (ticket_type_id, full_name, email, phone, note, quantity, amount_bani, status,
                       hold_expires_at, privacy_at, refund_policy_ack)
  values (p_type, p_name, lower(p_email), p_phone, p_note, p_qty, t.price_bani * p_qty,
          case when t.price_bani = 0 then 'confirmed' else 'awaiting_payment' end::ticket_status,
          case when t.price_bani = 0 then null else now() + make_interval(mins => p_hold_minutes) end,
          now(), true)
  returning * into result;
  return result;
end $$;
revoke execute on function public.reserve_ticket(uuid, text, text, text, text, int, int) from public, anon, authenticated;

-- NYE 2026 at Până Mâine Bar. Capacity left open (null); set it in admin if needed.
insert into ticket_types (event_slug, code, label_ro, price_bani, sales_until, sort) values
  ('nye-2026', 'buffet', 'Bilet cu bufet: acces eveniment + bufet', 20000, '2026-12-31T22:00:00+02:00', 1),
  ('nye-2026', 'bar',    'Doar acces la bar, fără bufet (intrare liberă)', 0, '2026-12-31T22:00:00+02:00', 2);
