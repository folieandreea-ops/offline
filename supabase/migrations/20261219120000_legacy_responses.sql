-- Raw answers from retired Microsoft Forms (NYE 2026, old feedback), visible to admins only.
create table if not exists legacy_responses (
  id bigint generated always as identity primary key,
  form text not null,
  ms_id int not null,
  submitted_at timestamptz,
  full_name text, email text, phone text,
  data jsonb not null default '{}',
  unique (form, ms_id)
);
alter table legacy_responses enable row level security;
revoke all on table legacy_responses from anon;
drop policy if exists admin_all_legacy on legacy_responses;
create policy admin_all_legacy on legacy_responses for all using (is_admin()) with check (is_admin());
