-- Morning setup test: the supervisor briefing and the pre-work inspection.
-- Only the tech writes, only into their own open visit; nothing can be edited
-- or deleted; a briefing with containment needs its negative air answers;
-- the manometer is a reading or "no manometer", never both or neither; a
-- problem item needs a note; an inspection saves all or nothing and a retry
-- saves nothing twice; the next day's tech can read yesterday's briefing to
-- carry it over but not another tech's inspection; firms stay separate.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A     reviewer at Firm A
--   Tech One     tech at Firm A, assigned to Job 1 (day 1)
--   Tech Two     tech at Firm A, assigned to Job 1 (day 2)
--   Tech Three   tech at Firm A, not assigned
--   Admin B      admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a4', 'tech.three@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a4', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client Two', '2 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1');

set local role authenticated;

-- 1. Day 1: Tech One checks in, gives the full briefing, and saves the inspection.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '3 hours');
insert into public.visit_briefings (
  id, firm_id, job_id, visit_id, work_area, at, saved_at, supervisor_name, containment, decon,
  negative_air_count, exhaust, respirator, full_body_suits, personal_samples_requested
) values (
  '00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
  '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', now() - interval '170 minutes', '2000-01-01',
  'Supervisor One', 'full', 'three_stage', 1, 'exterior', 'half_mask_hepa', true, false
);
select public.save_pre_work_inspection(
  '{"id":"00000000-0000-0000-0000-00000000c001","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "briefing_id":"00000000-0000-0000-0000-0000000b0001","at":"2026-10-03T13:30:00Z","entered_later":false,
    "later_reason":null,"manometer_reading":"-0.022","no_manometer":false,"work_authorized":true,
    "not_authorized_reason":null,"crew_licensed":true,"worker_count":4}'::jsonb,
  '[{"item":"containment_built","result":"ok","note":null,"label_shown":"Containment built"},
    {"item":"negative_air_machines","result":"ok","note":null,"label_shown":"Negative air machines installed"}]'::jsonb
);

do $$
begin
  if (select saved_at from public.visit_briefings) < now() - interval '1 minute' then
    raise exception 'FAIL 1a: the server did not stamp its own save time';
  end if;
  if (select count(*) from public.pre_work_inspection_items) <> 2
     or (select manometer_reading from public.pre_work_inspections) <> -0.022 then
    raise exception 'FAIL 1b: the inspection and its items were not saved as entered';
  end if;
  -- Saving the same inspection again (a retry) saves nothing twice.
  perform public.save_pre_work_inspection(
    '{"id":"00000000-0000-0000-0000-00000000c001","firm_id":"00000000-0000-0000-0000-00000000f00a",
      "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
      "briefing_id":"00000000-0000-0000-0000-0000000b0001","at":"2026-10-03T13:30:00Z","entered_later":false,
      "later_reason":null,"manometer_reading":"-0.022","no_manometer":false,"work_authorized":true,
      "not_authorized_reason":null,"crew_licensed":true,"worker_count":4}'::jsonb,
    '[{"item":"containment_built","result":"ok","note":null,"label_shown":"Containment built"}]'::jsonb
  );
  if (select count(*) from public.pre_work_inspections) <> 1 or (select count(*) from public.pre_work_inspection_items) <> 2 then
    raise exception 'FAIL 1c: a retried inspection was saved twice';
  end if;
  -- A second briefing for the same work area on the same visit is refused.
  begin
    insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
      respirator, full_body_suits, personal_samples_requested) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       ' basement BEDROOM ', now(), 'Supervisor One', 'none', 'papr', true, false);
    raise exception 'FAIL 1d: two briefings for one work area on one visit';
  exception when unique_violation then
    null;
  end;
  -- Full containment with no negative air answer is refused (no default).
  begin
    insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
      respirator, full_body_suits, personal_samples_requested) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), 'Supervisor One', 'full', 'three_stage', 'papr', true, false);
    raise exception 'FAIL 1e: full containment saved without a negative air count';
  exception when check_violation then
    null;
  end;
  -- Machines without where they exhaust are refused.
  begin
    insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
      negative_air_count, respirator, full_body_suits, personal_samples_requested) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), 'Supervisor One', 'full', 'three_stage', 2, 'papr', true, false);
    raise exception 'FAIL 1f: negative air machines saved without where they exhaust';
  exception when check_violation then
    null;
  end;
  -- A second work area on the same visit is fine (no containment: nothing else asked).
  insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
    respirator, full_body_suits, personal_samples_requested) values
    ('00000000-0000-0000-0000-0000000b0002', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
     '00000000-0000-0000-0000-00000000a151', 'Roof', now(), 'Supervisor One', 'none', 'half_mask_hepa', true, false);
  -- The manometer: both a reading and "no manometer" is refused...
  begin
    insert into public.pre_work_inspections (firm_id, job_id, visit_id, briefing_id, at, manometer_reading,
      no_manometer, work_authorized, crew_licensed, worker_count) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-0000000b0002', now(), -0.022, true, true, true, 4);
    raise exception 'FAIL 1g: a reading and "no manometer" were both saved';
  exception when check_violation then
    null;
  end;
  -- ...and so is neither.
  begin
    insert into public.pre_work_inspections (firm_id, job_id, visit_id, briefing_id, at, no_manometer, work_authorized, crew_licensed, worker_count) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-0000000b0002', now(), false, true, true, 4);
    raise exception 'FAIL 1h: an inspection was saved with no manometer answer';
  exception when check_violation then
    null;
  end;
  -- Not authorizing work needs a reason.
  begin
    insert into public.pre_work_inspections (firm_id, job_id, visit_id, briefing_id, at, no_manometer, work_authorized, crew_licensed, worker_count) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-0000000b0002', now(), true, false, true, 4);
    raise exception 'FAIL 1i: work was not authorized and no reason was given';
  exception when check_violation then
    null;
  end;
  -- A problem item with no note fails, and takes the whole inspection with it.
  begin
    perform public.save_pre_work_inspection(
      '{"id":"00000000-0000-0000-0000-00000000c002","firm_id":"00000000-0000-0000-0000-00000000f00a",
        "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
        "briefing_id":"00000000-0000-0000-0000-0000000b0002","at":"2026-10-03T13:30:00Z","entered_later":false,
        "later_reason":null,"manometer_reading":null,"no_manometer":true,"work_authorized":true,
        "not_authorized_reason":null,"crew_licensed":true,"worker_count":4}'::jsonb,
      '[{"item":"tools_staged","result":"problem","note":null,"label_shown":"Tools staged"}]'::jsonb
    );
    raise exception 'FAIL 1j: a problem item was saved without a note';
  exception when check_violation then
    null;
  end;
  if exists (select 1 from public.pre_work_inspections where id = '00000000-0000-0000-0000-00000000c002') then
    raise exception 'FAIL 1k: half an inspection was saved';
  end if;
  -- Nothing can be edited or deleted.
  begin
    update public.visit_briefings set supervisor_name = 'Changed';
    raise exception 'FAIL 1l: a briefing was edited';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.pre_work_inspections set manometer_reading = -0.030;
    raise exception 'FAIL 1m: a manometer reading was edited';
  exception when insufficient_privilege then
    null;
  end;
  begin
    delete from public.pre_work_inspection_items;
    raise exception 'FAIL 1n: a checklist item was deleted';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 2. Tech Three (not assigned) can't write into Tech One's visit or see any of it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
      respirator, full_body_suits, personal_samples_requested, created_by) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Kitchen', now(), 'Someone', 'none', 'papr', true, false, '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 2a: someone wrote a briefing into another tech''s visit';
  exception when insufficient_privilege then
    null;
  end;
  if (select count(*) from public.visit_briefings) + (select count(*) from public.pre_work_inspections)
     + (select count(*) from public.pre_work_inspection_items) <> 0 then
    raise exception 'FAIL 2b: an unassigned tech can see the job''s morning setup';
  end if;
end $$;

-- 3. Office sees everything but can't write.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_briefings) <> 2 or (select count(*) from public.pre_work_inspections) <> 1
     or (select count(*) from public.pre_work_inspection_items) <> 2 then
    raise exception 'FAIL 3a: office can''t see the firm''s morning setup';
  end if;
  begin
    insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
      respirator, full_body_suits, personal_samples_requested) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Kitchen', now(), 'Someone', 'none', 'papr', true, false);
    raise exception 'FAIL 3b: office wrote a briefing into a tech''s visit';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 4. Firm B sees nothing of Firm A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_briefings) + (select count(*) from public.pre_work_inspections)
     + (select count(*) from public.pre_work_inspection_items) <> 0 then
    raise exception 'FAIL 4: Firm B can see Firm A''s morning setup';
  end if;
end $$;

-- 5. Tech One checks out; the closed visit takes no more morning setup.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
update public.visits set checked_out_at = now() - interval '1 hour', checked_out_saved_at = now()
  where id = '00000000-0000-0000-0000-00000000a151';
do $$
begin
  begin
    perform public.save_pre_work_inspection(
      '{"id":"00000000-0000-0000-0000-00000000c003","firm_id":"00000000-0000-0000-0000-00000000f00a",
        "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
        "briefing_id":"00000000-0000-0000-0000-0000000b0002","at":"2026-10-03T13:30:00Z","entered_later":false,
        "later_reason":null,"manometer_reading":null,"no_manometer":true,"work_authorized":true,
        "not_authorized_reason":null,"crew_licensed":true,"worker_count":4}'::jsonb,
      '[]'::jsonb
    );
    raise exception 'FAIL 5: an inspection was added to a closed visit';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 6. Day 2: Tech Two reads yesterday's briefing and starts from it, but can't
--    see Tech One's inspection. A briefing can't carry over from another job.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a3', now() - interval '10 minutes');
do $$
begin
  if (select count(*) from public.visit_briefings where id = '00000000-0000-0000-0000-0000000b0001') <> 1 then
    raise exception 'FAIL 6a: the next day''s tech can''t read the previous briefing';
  end if;
  if (select count(*) from public.pre_work_inspections) + (select count(*) from public.pre_work_inspection_items) <> 0 then
    raise exception 'FAIL 6b: a tech can see another tech''s inspection';
  end if;
  insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
    negative_air_count, exhaust, respirator, full_body_suits, personal_samples_requested, carried_from) values
    ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a152',
     'Basement bedroom', now(), 'Supervisor One', 'full', 'three_stage', 2, 'exterior', 'half_mask_hepa', true, false,
     '00000000-0000-0000-0000-0000000b0001');
end $$;

reset role;
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a152';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a153', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2',
   '00000000-0000-0000-0000-0000000000a3', now() - interval '5 minutes');
do $$
begin
  begin
    insert into public.visit_briefings (firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
      negative_air_count, exhaust, respirator, full_body_suits, personal_samples_requested, carried_from) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000a153',
       'Basement bedroom', now(), 'Supervisor One', 'full', 'three_stage', 2, 'exterior', 'half_mask_hepa', true, false,
       '00000000-0000-0000-0000-0000000b0001');
    raise exception 'FAIL 6c: a briefing carried over from another job';
  exception when foreign_key_violation then
    null;
  end;
end $$;

reset role;
select 'PASS: all morning setup checks passed' as result;

rollback;
