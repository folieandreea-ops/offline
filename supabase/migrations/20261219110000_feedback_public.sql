-- Feedback can arrive without a booking link (public form, and legacy MS Forms answers).
alter table feedback alter column event_id drop not null;
alter table feedback add column if not exists event_label text;               -- e.g. "Speed dating 13 dec"
alter table feedback add column if not exists source text not null default 'web';  -- 'web' | 'legacy_msforms'

-- Legacy applications keep their original answer time.
alter table members add column if not exists legacy_submitted_at timestamptz;
