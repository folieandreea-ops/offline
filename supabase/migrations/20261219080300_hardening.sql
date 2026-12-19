-- Follow-up to init_signup_schema: clear advisor warnings 2 and 3.

-- Anonymous visitors never touch private tables directly (all public writes go through Edge Functions).
revoke all on table members, events, bookings, feedback, admins, stripe_events from anon;

-- is_admin() is only needed by logged-in users' RLS checks, not callable by the public.
revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;

-- Move citext out of the public schema (existing columns keep working).
alter extension citext set schema extensions;
