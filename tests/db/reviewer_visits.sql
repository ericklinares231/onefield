-- Reviewer visits test (IH field changes step 3, pilot firm's IH 2026-11-28:
-- the reviewer must also be able to do field visits). A reviewer assigned to
-- a job checks in, gives the briefing, saves the pre-work inspection (work
-- stopped on a failing reading), fixes it with a re-check, adds a log line and
-- checks out, all under the same rules as a tech. A reviewer who isn't
-- assigned can't check in.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented): Admin A, Reviewer One (assigned), Reviewer Two (not assigned).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a1', 'reviewer.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a4', 'reviewer.two@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a4', 'reviewer');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a0');

set local role authenticated;

-- 1. Reviewer Two (not assigned) can't check in.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
      ('00000000-0000-0000-0000-00000000a159', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-0000000000a4', now());
    raise exception 'FAIL 1: a reviewer who is not assigned checked in';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. Reviewer One (assigned) does the whole visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a1', now() - interval '3 hours');
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
  negative_air_count, exhaust, respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', now() - interval '170 minutes',
   'Supervisor One', 'full', 'three_stage', 1, 'exterior', 'half_mask_hepa', true, false);
select public.save_pre_work_inspection(
  jsonb_build_object('at', now() - interval '160 minutes') ||
  '{"id":"00000000-0000-0000-0000-00000000c001","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "briefing_id":"00000000-0000-0000-0000-0000000b0001","entered_later":false,
    "later_reason":null,"crew_licensed":true,"worker_count":3,"manometer_reading":"-0.012","no_manometer":false,
    "work_authorized":false,"not_authorized_reason":"Work stopped: manometer -0.012 in. w.c. does not meet -0.020 in. w.c."}'::jsonb,
  '[{"item":"containment_built","result":"ok","note":null,"label_shown":"Containment built in the work area"}]'::jsonb
);
insert into public.work_rechecks (id, firm_id, job_id, visit_id, inspection_id, at, cause, fix, manometer_reading, work_authorized) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
   '00000000-0000-0000-0000-00000000c001', now() - interval '2 hours', 'Exhaust hose off', 'Reattached', -0.025, true);
insert into public.visit_log (id, firm_id, job_id, visit_id, kind, at, body) values
  ('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'note', now() - interval '1 hour', 'Daily visual inspection');
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';

do $$
begin
  if (select count(*) from public.visit_briefings) <> 1 or (select count(*) from public.pre_work_inspections) <> 1
     or (select count(*) from public.work_rechecks where work_authorized) <> 1 or (select count(*) from public.visit_log where kind = 'note') <> 1 then
    raise exception 'FAIL 2a: the reviewer''s visit was not saved';
  end if;
  if (select checked_out_at from public.visits where id = '00000000-0000-0000-0000-00000000a151') is null then
    raise exception 'FAIL 2b: the reviewer could not check out';
  end if;
end $$;

-- 3. An assigned reviewer can't write into a tech's open visit.
reset role;
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now());
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '30 minutes');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.visit_log (id, firm_id, job_id, visit_id, kind, at, body) values
      ('00000000-0000-0000-0000-0000000d0002', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a152', 'note', now(), 'Written into someone else''s visit');
    raise exception 'FAIL 3: a reviewer wrote into a tech''s visit';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. The admin sees the reviewer's visit like any other.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visits where user_id = '00000000-0000-0000-0000-0000000000a1') <> 1 then
    raise exception 'FAIL 4: the admin could not see the reviewer''s visit';
  end if;
end $$;

reset role;
select 'reviewer_visits: all checks passed' as result;

rollback;
