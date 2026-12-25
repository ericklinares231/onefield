-- Sample IDs unique across the firm for the day, and the drywall removal method
-- (migration 20261225000034). Two jobs of one firm on the same day get 01 and 02, not
-- 01 twice; another firm starts at 01; a reused ID is refused.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Techs T and V (Firm A, two jobs), Tech U (Firm B).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.v@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b2', 'tech.u@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b2', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client Two', '2 Test St', 'MD', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000010c1', '00000000-0000-0000-0000-00000000f00b', 'asbestos_monitoring', 'Client Three', '3 Test St', 'VA', '00000000-0000-0000-0000-0000000000b2');
-- One open visit per person: Tech V has the second job.
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-0000000000a3', now()),
  ('00000000-0000-0000-0000-00000000a153', '00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000010c1', '00000000-0000-0000-0000-0000000000b2', now());

-- Background samples, numbered by the database, started on 2026-12-28.
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_type, purpose, method, location, utc_offset_minutes, created_by, flow_pre_lpm, calibrated_at, started_at) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Room 1', 'BG', 'clearance', 'PCM', 'Center', -300, '00000000-0000-0000-0000-0000000000a2', 10.0, '2026-12-28 13:00:00+00', '2026-12-28 14:00:00+00'),
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000a152', 'Room 2', 'BG', 'clearance', 'PCM', 'Center', -300, '00000000-0000-0000-0000-0000000000a3', 10.0, '2026-12-28 13:00:00+00', '2026-12-28 15:00:00+00'),
  ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000010c1', '00000000-0000-0000-0000-00000000a153', 'Room 3', 'BG', 'clearance', 'PCM', 'Center', -300, '00000000-0000-0000-0000-0000000000b2', 10.0, '2026-12-28 13:00:00+00', '2026-12-28 15:00:00+00');

do $$
begin
  if (select sample_code from public.air_samples where id = '00000000-0000-0000-0000-0000000005a1') <> '122826-01' then raise exception 'FAIL 1a: first sample of the day isn''t 01'; end if;
  if (select sample_code from public.air_samples where id = '00000000-0000-0000-0000-0000000005a2') <> '122826-02' then raise exception 'FAIL 1b: a second job the same day restarted at 01'; end if;
  if (select sample_code from public.air_samples where id = '00000000-0000-0000-0000-0000000005b1') <> '122826-01' then raise exception 'FAIL 1c: another firm didn''t start at 01'; end if;
  -- A reused ID in the same firm is refused, even on a different job.
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, created_by) values
      ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000a152', 'Room 2', '122826-01', 'FB', 'blank', 'PCM', 'Field blank', -300, '00000000-0000-0000-0000-0000000000a3');
    raise exception 'FAIL 2: a reused ID was accepted on another job';
  exception when unique_violation then null;
  end;
  -- 3. The drywall method is allowed.
  if pg_get_constraintdef((select oid from pg_constraint where conname = 'visit_scope_items_removal_method_check')) not like '%cut_sections%' then
    raise exception 'FAIL 3: the drywall method isn''t allowed';
  end if;
end $$;

select 'firm sample ids: all checks passed' as result;

rollback;
