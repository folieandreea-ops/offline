-- Admin access by Google-verified email (allowlist). is_admin() now accepts either
-- a row in admins (by user id) or a signed-in user whose verified email is listed here.
create table admin_emails (email text primary key check (email = lower(email)), added_at timestamptz not null default now());
alter table admin_emails enable row level security;          -- no policies: readable only via is_admin()
revoke all on table admin_emails from anon, authenticated;

insert into admin_emails (email) values ('folieandreea@gmail.com'), ('ana_ichim88@yahoo.com');

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from admins where user_id = auth.uid())
      or exists (
        select 1 from admin_emails a
        join auth.users u on u.id = auth.uid()
        where a.email = lower(u.email) and u.email_confirmed_at is not null
      )
$$;
revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;
