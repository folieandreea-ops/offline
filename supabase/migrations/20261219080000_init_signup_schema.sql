create extension if not exists citext;

create type member_status  as enum ('pending','approved','rejected','banned');
create type booking_status as enum ('awaiting_payment','paid','cancelled','expired','refunded');
create type gender         as enum ('f','m','undisclosed');

create table admins (user_id uuid primary key references auth.users on delete cascade);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from admins where user_id = auth.uid()) $$;

create table members (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid unique references auth.users on delete set null, -- linked on first magic-link login
  email           citext unique not null,
  full_name       text not null,
  phone           text not null,            -- E.164
  city            text,
  gender          gender not null,
  age_band        text not null,            -- '20-26' | '27-34' | '35-42' | '43+'
  answers         jsonb not null default '{}', -- lifestyle, motivation, wishes, seating notes
  photo_consent   boolean not null,
  marketing_opt_in boolean not null default false,
  consent_version text not null,            -- privacy notice version shown
  consent_at      timestamptz not null,
  status          member_status not null default 'pending',
  admin_note      text,
  source          text not null default 'web', -- 'web' | 'legacy_msforms'
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz
);

create table events (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,
  title_ro      text not null,
  title_en      text,
  starts_at     timestamptz not null,
  venue         text,
  price_bani    int  not null,              -- 12000 = 120 lei
  cap_f         int  not null,
  cap_m         int  not null,
  booking_open  boolean not null default false,
  cancel_until  timestamptz,
  created_at    timestamptz not null default now()
);

create table bookings (
  id                uuid primary key default gen_random_uuid(),
  member_id         uuid not null references members on delete cascade,
  event_id          uuid not null references events on delete restrict,
  status            booking_status not null default 'awaiting_payment',
  amount_bani       int not null,
  stripe_session_id text unique,
  hold_expires_at   timestamptz,            -- seat held 30 min while paying
  checked_in_at     timestamptz,
  created_at        timestamptz not null default now(),
  unique (member_id, event_id)
);

create table feedback (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid unique references bookings on delete set null,
  event_id    uuid not null references events,
  rating      int not null check (rating between 1 and 5),
  answers     jsonb not null default '{}',
  wants_intro_with text,                   -- "someone you clicked with"
  created_at  timestamptz not null default now()
);

create table stripe_events (id text primary key, received_at timestamptz not null default now());

-- Public, safe view of seats left (no personal data).
create view event_availability with (security_invoker = false) as
select e.id, e.slug, e.title_ro, e.title_en, e.starts_at, e.venue, e.price_bani,
  e.cap_f - count(*) filter (where m.gender='f' and (b.status='paid' or (b.status='awaiting_payment' and b.hold_expires_at > now()))) as left_f,
  e.cap_m - count(*) filter (where m.gender='m' and (b.status='paid' or (b.status='awaiting_payment' and b.hold_expires_at > now()))) as left_m
from events e
left join bookings b on b.event_id = e.id
left join members m on m.id = b.member_id
where e.booking_open
group by e.id;

-- RLS: anon gets nothing on tables. Writes from the public go through Edge Functions (service role).
alter table admins        enable row level security;
alter table members       enable row level security;
alter table events        enable row level security;
alter table bookings      enable row level security;
alter table feedback      enable row level security;
alter table stripe_events enable row level security;

create policy admin_all_members  on members  for all using (is_admin()) with check (is_admin());
create policy admin_all_events   on events   for all using (is_admin()) with check (is_admin());
create policy admin_all_bookings on bookings for all using (is_admin()) with check (is_admin());
create policy admin_all_feedback on feedback for all using (is_admin()) with check (is_admin());
create policy admin_read_admins  on admins   for select using (is_admin());

create policy member_self_read on members  for select using (user_id = auth.uid());
create policy member_own_bookings on bookings for select
  using (member_id in (select id from members where user_id = auth.uid()));

grant select on event_availability to anon, authenticated;
