-- Manometer stops work test (IH field changes step 2): with containment, work
-- is authorized only on a passing reading; a failing reading or no manometer
-- can't authorize; without containment no reading is needed. Re-checks: a
-- reading is required with containment (none without), only a passing one
-- authorizes, nothing after work is authorized, only the tech on their own
-- open visit adds one, nothing can be changed, the office sees every one.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented): Office A (reviewer), Tech One (assigned), Tech Two (assigned).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '3 hours');
-- Two work areas: one with full containment, one without.
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
  negative_air_count, exhaust, respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', now() - interval '170 minutes',
   'Supervisor One', 'full', 'three_stage', 2, 'exterior', 'half_mask_hepa', true, false);
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
  respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0002', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Roof', now() - interval '160 minutes', 'Supervisor One', 'none', 'half_mask_hepa', true, false);

do $$
declare
  insp jsonb := '{"id":"00000000-0000-0000-0000-00000000c001","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "briefing_id":"00000000-0000-0000-0000-0000000b0001","at":"2026-10-03T13:30:00Z","entered_later":false,
    "later_reason":null,"crew_licensed":true,"worker_count":4}'::jsonb;
begin
  -- 1. A failing reading can't authorize work.
  begin
    perform public.save_pre_work_inspection(insp || '{"manometer_reading":"-0.012","no_manometer":false,"work_authorized":true,"not_authorized_reason":null}'::jsonb, '[]'::jsonb);
    raise exception 'FAIL 1: work was authorized on a failing reading';
  exception when check_violation then null;
  end;
  -- 2. Nor can "no manometer on site" (with containment).
  begin
    perform public.save_pre_work_inspection(insp || '{"manometer_reading":null,"no_manometer":true,"work_authorized":true,"not_authorized_reason":null}'::jsonb, '[]'::jsonb);
    raise exception 'FAIL 2: work was authorized with no manometer';
  exception when check_violation then null;
  end;
  -- 3. Work stopped is saved, with the reason.
  perform public.save_pre_work_inspection(insp || '{"manometer_reading":"-0.012","no_manometer":false,"work_authorized":false,
    "not_authorized_reason":"Work stopped: manometer -0.012 in. w.c. does not meet -0.020 in. w.c."}'::jsonb, '[]'::jsonb);
  -- 4. Without containment no reading is needed (here saved "not yet", to re-check below).
  perform public.save_pre_work_inspection(insp || '{"id":"00000000-0000-0000-0000-00000000c002","briefing_id":"00000000-0000-0000-0000-0000000b0002",
    "manometer_reading":null,"no_manometer":true,"work_authorized":false,"not_authorized_reason":"Waiting on the roof hatch key"}'::jsonb, '[]'::jsonb);
  if (select count(*) from public.pre_work_inspections) <> 2 then raise exception 'FAIL 3/4: the inspections were not saved'; end if;
end $$;

-- 4b. Without containment, work is authorized with no reading.
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
  respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0003', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Garage', now() - interval '150 minutes', 'Supervisor One', 'none', 'half_mask_hepa', true, false);
do $$
begin
  perform public.save_pre_work_inspection('{"id":"00000000-0000-0000-0000-00000000c003","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "briefing_id":"00000000-0000-0000-0000-0000000b0003","at":"2026-10-03T13:40:00Z","entered_later":false,"later_reason":null,
    "crew_licensed":true,"worker_count":4,"manometer_reading":null,"no_manometer":true,"work_authorized":true,
    "not_authorized_reason":null}'::jsonb, '[]'::jsonb);
  if not (select work_authorized from public.pre_work_inspections where id = '00000000-0000-0000-0000-00000000c003') then
    raise exception 'FAIL 4b: work was not authorized without containment';
  end if;
end $$;

-- 5. Re-checks on the failing work area.
do $$
begin
  -- A re-check that authorizes on a failing reading is refused.
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c001', now(), 'Hose off', 'Reattached', -0.015, true);
    raise exception 'FAIL 5a: a failing re-check authorized work';
  exception when check_violation then null;
  end;
  -- With containment a reading is required.
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c001', now(), 'Hose off', 'Reattached', null, false);
    raise exception 'FAIL 5b: a re-check with containment was saved without a reading';
  exception when check_violation then null;
  end;
  -- A cause and a fix are required.
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c001', now(), ' ', 'Reattached', -0.025, true);
    raise exception 'FAIL 5c: a re-check was saved without a cause';
  exception when check_violation then null;
  end;
  -- Entered later needs a reason.
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized, entered_later) values
      ('00000000-0000-0000-0000-0000000e0008', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c002', now(), 'x', 'y', null, false, true);
    raise exception 'FAIL 5e: a re-check entered later was saved without a reason';
  exception when check_violation then null;
  end;
  -- A failing re-check is kept (work still stopped)...
  insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
    ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
     '00000000-0000-0000-0000-00000000c001', now() - interval '20 minutes', 'Hose off', 'Reattached', -0.015, false);
  -- ...then a passing one authorizes work.
  insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
    ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
     '00000000-0000-0000-0000-00000000c001', now() - interval '10 minutes', 'Seal open at the door', 'Resealed', -0.025, true);
  -- Nothing more once work is authorized.
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c001', now(), 'x', 'y', -0.030, true);
    raise exception 'FAIL 5d: a re-check was added after work was authorized';
  exception when check_violation then null;
  end;
  -- 6. Without containment a re-check takes no reading.
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0004', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c002', now(), 'Hatch locked', 'Key arrived', -0.025, true);
    raise exception 'FAIL 6a: a re-check without containment took a reading';
  exception when check_violation then null;
  end;
  insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
    ('00000000-0000-0000-0000-0000000e0004', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
     '00000000-0000-0000-0000-00000000c002', now(), 'Hatch locked', 'Key arrived', null, true);
  -- 7. Nothing can be changed or deleted.
  begin
    update public.work_rechecks set fix = 'changed';
    raise exception 'FAIL 7a: a re-check was changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.work_rechecks;
    raise exception 'FAIL 7b: a re-check was deleted';
  exception when insufficient_privilege then null;
  end;
  if (select saved_at from public.work_rechecks where id = '00000000-0000-0000-0000-0000000e0001') < now() - interval '1 minute' then
    raise exception 'FAIL 7c: the server did not stamp its own save time';
  end if;
end $$;

-- 8. Tech Two can't add a re-check to Tech One's visit, and can't see them.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.work_rechecks) <> 0 then raise exception 'FAIL 8a: another tech saw the re-checks'; end if;
  -- Tech Two, on their own open visit, can't ask about Tech One's inspection.
  insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
    ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
     '00000000-0000-0000-0000-0000000000a3', now() - interval '1 hour');
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0007', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a152',
       '00000000-0000-0000-0000-00000000c001', now(), 'x', 'y', -0.030, false);
    raise exception 'FAIL 8c: a re-check reached another tech''s inspection';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0005', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c001', now(), 'x', 'y', -0.030, false);
    raise exception 'FAIL 8b: another tech added a re-check';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 9. The reviewer sees every re-check.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.work_rechecks) <> 3 then raise exception 'FAIL 9: the reviewer could not see the re-checks'; end if;
end $$;

-- 10. A closed visit takes no re-check.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';
do $$
begin
  begin
    insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
      ('00000000-0000-0000-0000-0000000e0006', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       '00000000-0000-0000-0000-00000000c001', now(), 'x', 'y', -0.030, false);
    raise exception 'FAIL 10: a re-check was added to a closed visit';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'work_rechecks: all checks passed' as result;

rollback;
