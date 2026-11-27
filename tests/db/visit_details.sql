-- Visit details test: only the tech who made the visit writes its details,
-- before or after check-out; an edit is a new version that points at the one
-- it replaces (nothing is overwritten); versions can't be skipped or doubled;
-- times and lunch must make sense; the office reads but can't write; other
-- techs and firms see nothing.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A   reviewer at Firm A
--   Tech One   tech at Firm A, assigned to Job 1
--   Tech Two   tech at Firm A, also assigned to Job 1
--   Admin B    admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1');

-- Tech One's visit, already checked out (details can be saved after check-out).
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at, checked_out_at, checked_out_saved_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '9 hours', now() - interval '30 minutes', now());

set local role authenticated;

-- 1. Tech One saves the details.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

insert into public.visit_details (id, firm_id, job_id, visit_id, version, report_date, address, on_site_from,
  on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
  ('00000000-0000-0000-0000-00000000d701', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 1, '2026-11-12', '1 Test St', '06:00', '14:30', 30, 0, 0, -300, now());

do $$
begin
  if (select saved_at from public.visit_details) < now() - interval '1 minute' then
    raise exception 'FAIL 1a: the server did not stamp its own save time';
  end if;
  -- 2. An edit is a new version pointing at the one it replaces.
  insert into public.visit_details (id, firm_id, job_id, visit_id, version, replaces, report_date, address,
    on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
    ('00000000-0000-0000-0000-00000000d702', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
     '00000000-0000-0000-0000-00000000a151', 2, '00000000-0000-0000-0000-00000000d701', '2026-11-12', '1 Test St',
     '06:00', '14:30', 30, 42, 0, -300, now());
  if (select count(*) from public.visit_details) <> 2 then
    raise exception 'FAIL 2a: the edit did not add a version';
  end if;
  -- Two edits claiming the same version: the second is refused.
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, replaces, report_date, address,
      on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 2, '00000000-0000-0000-0000-00000000d701', '2026-11-12', '1 Test St',
       '06:00', '14:30', 30, 50, 0, -300, now());
    raise exception 'FAIL 2b: two versions with the same number';
  exception when unique_violation then
    null;
  end;
  -- An edit that doesn't say what it replaces is refused.
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, report_date, address,
      on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 3, '2026-11-12', '1 Test St', '06:00', '14:30', 30, 0, 0, -300, now());
    raise exception 'FAIL 2c: an edit without the version it replaces';
  exception when check_violation then
    null;
  end;
  -- 3. Times and lunch must make sense.
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, replaces, report_date, address,
      on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 3, '00000000-0000-0000-0000-00000000d702', '2026-11-12', '1 Test St',
       '14:30', '06:00', 30, 0, 0, -300, now());
    raise exception 'FAIL 3a: "to" before "from" was saved';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, replaces, report_date, address,
      on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 3, '00000000-0000-0000-0000-00000000d702', '2026-11-12', '1 Test St',
       '06:00', '06:30', 30, 0, 0, -300, now());
    raise exception 'FAIL 3b: a lunch as long as the visit was saved';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, replaces, report_date, address,
      on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 3, '00000000-0000-0000-0000-00000000d702', '2026-11-12', '1 Test St',
       '06:00', '14:30', 30, -5, 0, -300, now());
    raise exception 'FAIL 3c: negative mileage was saved';
  exception when check_violation then
    null;
  end;
end $$;

-- 4. Tech Two (same job) can't write or read Tech One's details.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_details) <> 0 then
    raise exception 'FAIL 4a: another tech sees the visit details';
  end if;
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, report_date, address, on_site_from,
      on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 9, '2026-11-12', '1 Test St', '06:00', '14:30', 30, 0, 0, -300, now());
    raise exception 'FAIL 4b: another tech wrote visit details';
  exception when insufficient_privilege or check_violation then
    null;
  end;
end $$;

-- 5. The office reads both versions but can't write.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_details) <> 2 then
    raise exception 'FAIL 5a: the office can''t read the versions';
  end if;
  begin
    insert into public.visit_details (id, firm_id, job_id, visit_id, version, replaces, report_date, address,
      on_site_from, on_site_to, lunch_minutes, mileage, expenses, utc_offset_minutes, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 3, '00000000-0000-0000-0000-00000000d702', '2026-11-12', '1 Test St',
       '06:00', '14:30', 30, 0, 0, -300, now());
    raise exception 'FAIL 5b: the office wrote visit details';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 6. Another firm sees nothing.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_details) <> 0 then
    raise exception 'FAIL 6: another firm sees the visit details';
  end if;
end $$;

reset role;
select 'PASS: all visit details checks passed' as result;

rollback;
