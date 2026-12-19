-- Which quota a booking counts against (needed for 'undisclosed' members).
alter table bookings add column if not exists quota_side text check (quota_side in ('f','m'));

-- Atomically holds a seat for an approved member, respecting per-gender caps.
-- Called only by the `book` Edge Function (service role).
create or replace function public.reserve_seat(p_member uuid, p_event uuid, p_hold_minutes int default 30)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  ev  events;
  mem members;
  taken_f int;
  taken_m int;
  side text;
  existing bookings;
  result bookings;
begin
  select * into ev from events where id = p_event for update;  -- serialises bookings per event
  if not found or not ev.booking_open or ev.starts_at < now() then
    raise exception 'event_closed' using errcode = 'P0001';
  end if;

  select * into mem from members where id = p_member;
  if not found or mem.status <> 'approved' then
    raise exception 'member_not_approved' using errcode = 'P0001';
  end if;

  select * into existing from bookings where member_id = p_member and event_id = p_event;
  if found then
    if existing.status = 'paid' then
      raise exception 'already_booked' using errcode = 'P0001';
    end if;
    if existing.status = 'awaiting_payment' and existing.hold_expires_at > now() then
      return existing;  -- reuse live hold
    end if;
    delete from bookings where id = existing.id;  -- expired/cancelled: start over
  end if;

  select
    count(*) filter (where m.gender = 'f' or (m.gender = 'undisclosed' and b.quota_side = 'f')),
    count(*) filter (where m.gender = 'm' or (m.gender = 'undisclosed' and b.quota_side = 'm'))
  into taken_f, taken_m
  from bookings b join members m on m.id = b.member_id
  where b.event_id = p_event
    and (b.status = 'paid' or (b.status = 'awaiting_payment' and b.hold_expires_at > now()));

  side := case
    when mem.gender = 'f' then 'f'
    when mem.gender = 'm' then 'm'
    when ev.cap_f - taken_f >= ev.cap_m - taken_m then 'f'
    else 'm' end;

  if (side = 'f' and taken_f >= ev.cap_f) or (side = 'm' and taken_m >= ev.cap_m) then
    raise exception 'sold_out' using errcode = 'P0001';
  end if;

  insert into bookings (member_id, event_id, status, amount_bani, hold_expires_at, quota_side)
  values (p_member, p_event, 'awaiting_payment', ev.price_bani, now() + make_interval(mins => p_hold_minutes), side)
  returning * into result;
  return result;
end $$;

revoke execute on function public.reserve_seat(uuid, uuid, int) from public, anon, authenticated;

-- Seat counts must honour quota_side too.
create or replace view event_availability with (security_invoker = false) as
select e.id, e.slug, e.title_ro, e.title_en, e.starts_at, e.venue, e.price_bani,
  e.cap_f - count(b.id) filter (where coalesce(b.quota_side, case m.gender when 'm' then 'm' else 'f' end) = 'f') as left_f,
  e.cap_m - count(b.id) filter (where coalesce(b.quota_side, case m.gender when 'm' then 'm' else 'f' end) = 'm') as left_m
from events e
left join bookings b on b.event_id = e.id
  and (b.status = 'paid' or (b.status = 'awaiting_payment' and b.hold_expires_at > now()))
left join members m on m.id = b.member_id
where e.booking_open and e.starts_at > now()
group by e.id;
grant select on event_availability to anon, authenticated;

-- Logged-in members may read event details (shown next to their own bookings).
create policy events_read_authenticated on events for select to authenticated using (true);
