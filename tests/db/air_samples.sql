-- Air samples test (step 1): new firms get the sample-type list; a tech starts
-- samples only on their own open visit; the purpose comes from the firm's list;
-- a reused sample ID on a job is refused; a field blank has no pump; the tech
-- stops their own running sample once and can change nothing else; nobody
-- deletes; office sees firm samples, other firms see nothing; a clearance area
-- is recorded once per work area per visit; only admins edit sample types.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Admin A    admin of Firm A
--   Office A   reviewer at Firm A
--   Tech One   tech at Firm A, assigned to Job 1, checked in
--   Tech Two   tech at Firm A, not assigned
--   Admin B    admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

-- 0. A new firm gets the 8 sample types.
do $$
begin
  if (select count(*) from public.sample_types where firm_id = '00000000-0000-0000-0000-00000000f00a') <> 8 then
    raise exception 'FAIL 0: a new firm did not get the sample-type list';
  end if;
end $$;

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1');

set local role authenticated;

-- Tech One checks in.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', '2026-10-03 13:00:00+00');

-- 1. Tech One starts a background sample (purpose sent wrong on purpose) and a field blank.
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location,
                                utc_offset_minutes, flow_pre_lpm, calibrated_at, started_at) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-01', 'BG', 'clearance', 'PCM', 'Decon entrance',
   -240, 10.0, now() - interval '2 hours', now() - interval '2 hours');
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes) values
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-02', 'FB', 'blank', 'PCM', 'Field blank', -240);

do $$
begin
  if (select purpose from public.air_samples where id = '00000000-0000-0000-0000-0000000005a1') <> 'background' then
    raise exception 'FAIL 1a: the purpose did not come from the firm''s list';
  end if;
  if (select start_saved_at from public.air_samples where id = '00000000-0000-0000-0000-0000000005a1') < now() - interval '1 minute' then
    raise exception 'FAIL 1b: the server did not stamp its own save time';
  end if;

  -- 2. The same sample ID again on this job is refused (100326-03 used twice on Test job B's sheet).
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, started_at)
    values ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
            '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-01', 'EV', 'area', 'PCM', 'Laundry closet', -240, 12.0, now());
    raise exception 'FAIL 2: a reused sample ID was accepted';
  exception when unique_violation then null;
  end;

  -- 3. A type not on the firm's list is refused.
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, started_at)
    values ('00000000-0000-0000-0000-0000000005a4', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
            '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-04', 'ZZ', 'area', 'PCM', 'Nowhere', -240, 12.0, now());
    raise exception 'FAIL 3: an unknown sample type was accepted';
  exception when foreign_key_violation then null;
  end;

  -- 4. A field blank with a pump flow is refused; a pumped sample without a start is refused.
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm)
    values ('00000000-0000-0000-0000-0000000005a5', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
            '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-05', 'FB', 'blank', 'PCM', 'Field blank', -240, 5.0);
    raise exception 'FAIL 4a: a field blank with a flow was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm)
    values ('00000000-0000-0000-0000-0000000005a6', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
            '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-06', 'EV', 'area', 'PCM', 'Decon', -240, 12.0);
    raise exception 'FAIL 4b: a pumped sample with no start was accepted';
  exception when check_violation then null;
  end;
end $$;

-- 4b. With no ID sent, the database gives the next one for the job and that day
-- (the phone's local date): Oct 3, 2026 on US Eastern time → 100326-03.
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_type, purpose, method, location,
                                utc_offset_minutes, flow_pre_lpm, started_at) values
  ('00000000-0000-0000-0000-0000000005a8', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 'EV', 'area', 'PCM', 'Laundry closet',
   -240, 12.0, '2026-10-03 14:00:00+00');
do $$
begin
  if (select sample_code from public.air_samples where id = '00000000-0000-0000-0000-0000000005a8') <> '100326-03' then
    raise exception 'FAIL 4b: the database did not give the next sample ID (got %)',
      (select sample_code from public.air_samples where id = '00000000-0000-0000-0000-0000000005a8');
  end if;
end $$;

-- 4c. A start before check-in is refused; a stop reason without a stop is refused.
do $$
begin
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, started_at)
    values ('00000000-0000-0000-0000-0000000005a9', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
            '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 'EV', 'area', 'PCM', 'Decon', -240, 12.0, '2026-10-03 12:00:00+00');
    raise exception 'FAIL 4c: a start before check-in was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.air_samples set stop_entered_later = true, stop_reason = 'made up' where id = '00000000-0000-0000-0000-0000000005a8';
    raise exception 'FAIL 4d: a stop reason without a stop was accepted';
  exception when check_violation then null;
  end;
end $$;

-- 5. Tech One stops the running sample, once; can't change anything else; can't delete.
update public.air_samples set stopped_at = now() - interval '1 hour', flow_post_lpm = 10.0
  where id = '00000000-0000-0000-0000-0000000005a1';
do $$
declare n integer;
begin
  if (select stop_saved_at from public.air_samples where id = '00000000-0000-0000-0000-0000000005a1') is null then
    raise exception 'FAIL 5a: stopping was not saved';
  end if;
  update public.air_samples set stopped_at = now(), flow_post_lpm = 9.0 where id = '00000000-0000-0000-0000-0000000005a1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 5b: a stopped sample was stopped again'; end if;
  begin
    update public.air_samples set location = 'Somewhere else' where id = '00000000-0000-0000-0000-0000000005a2';
    raise exception 'FAIL 5c: the location could be changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.air_samples where id = '00000000-0000-0000-0000-0000000005a2';
    raise exception 'FAIL 5d: a sample could be deleted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. Clearance area: once per work area per visit.
insert into public.clearance_areas (id, firm_id, job_id, visit_id, work_area, square_feet) values
  ('00000000-0000-0000-0000-0000000005c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 150);
do $$
begin
  begin
    insert into public.clearance_areas (id, firm_id, job_id, visit_id, work_area, square_feet) values
      ('00000000-0000-0000-0000-0000000005c2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 200);
    raise exception 'FAIL 6: a second size for the same work area was accepted';
  exception when unique_violation then null;
  end;
end $$;

-- 7. Tech Two can't add samples to Tech One's visit, and can't see them.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, started_at)
    values ('00000000-0000-0000-0000-0000000005a7', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
            '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-07', 'EV', 'area', 'PCM', 'Decon', -240, 12.0, now());
    raise exception 'FAIL 7a: a tech added a sample to someone else''s visit';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.air_samples) <> 0 then raise exception 'FAIL 7b: a tech saw another tech''s samples'; end if;
  -- ...and can't add sample types.
  begin
    insert into public.sample_types (firm_id, code, label, purpose, sort_order)
    values ('00000000-0000-0000-0000-00000000f00a', 'XX', 'Made up', 'area', 9);
    raise exception 'FAIL 7c: a tech added a sample type';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 8. Office sees the firm's samples; Admin B (other firm) sees none of them.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.air_samples) <> 3 then raise exception 'FAIL 8a: office did not see the firm''s samples'; end if;
  if (select count(*) from public.clearance_areas) <> 1 then raise exception 'FAIL 8b: office did not see the clearance area'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.air_samples) <> 0 then raise exception 'FAIL 8c: another firm saw samples'; end if;
  if (select count(*) from public.sample_types where firm_id = '00000000-0000-0000-0000-00000000f00a') <> 0 then
    raise exception 'FAIL 8d: another firm saw this firm''s sample types';
  end if;
end $$;

-- 9. Admin A adds and switches off a sample type.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.sample_types (firm_id, code, label, purpose, sort_order)
values ('00000000-0000-0000-0000-00000000f00a', 'PC', 'Perimeter (custom)', 'area', 9);
update public.sample_types set active = false where firm_id = '00000000-0000-0000-0000-00000000f00a' and code = 'PC';

reset role;
select 'air_samples: all checks passed' as result;
rollback;
