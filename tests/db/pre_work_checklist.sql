-- Pre-work checklist additions test (IH field changes step 1): every new
-- inspection records crew licensed + number of workers (1-200); the new setup
-- boxes save; the two replaced boxes are refused on new inspections, taking
-- the whole save with them.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented): Office A (reviewer), Tech One (tech, assigned).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '3 hours');
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment, decon,
  negative_air_count, exhaust, respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', now() - interval '170 minutes',
   'Supervisor One', 'full', 'three_stage', 2, 'exterior', 'half_mask_hepa', true, false);

do $$
declare
  base jsonb := '{"id":"00000000-0000-0000-0000-00000000c001","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "briefing_id":"00000000-0000-0000-0000-0000000b0001","at":"2026-10-03T13:30:00Z","entered_later":false,
    "later_reason":null,"manometer_reading":"-0.022","no_manometer":false,"work_authorized":true,
    "not_authorized_reason":null}'::jsonb;
  boxes jsonb := '[{"item":"decon_units","result":"ok","note":null,"label_shown":"Decon unit built"},
    {"item":"signage","result":"ok","note":null,"label_shown":"Signage posted"},
    {"item":"seal_windows","result":"ok","note":null,"label_shown":"Windows sealed"},
    {"item":"seal_vents","result":"ok","note":null,"label_shown":"Vents sealed"},
    {"item":"seal_ducts","result":"problem","note":"duct tape loose at the return","label_shown":"Ducts sealed"},
    {"item":"seal_light_fixtures","result":"ok","note":null,"label_shown":"Light fixtures sealed"},
    {"item":"seal_sprinklers","result":"ok","note":null,"label_shown":"Sprinkler heads sealed"},
    {"item":"negative_air_machines","result":"ok","note":null,"label_shown":"Negative air machines installed"},
    {"item":"exhaust","result":"ok","note":null,"label_shown":"Negative air exhausting"}]'::jsonb;
begin
  -- 1. No crew answers: refused.
  begin
    perform public.save_pre_work_inspection(base, '[]'::jsonb);
    raise exception 'FAIL 1: an inspection without the crew was saved';
  exception when check_violation then null;
  end;
  -- 2. Licensed but no worker count (or the other way round): refused.
  begin
    perform public.save_pre_work_inspection(base || '{"crew_licensed":true}'::jsonb, '[]'::jsonb);
    raise exception 'FAIL 2a: crew licensed was saved without the number of workers';
  exception when check_violation then null;
  end;
  begin
    perform public.save_pre_work_inspection(base || '{"worker_count":4}'::jsonb, '[]'::jsonb);
    raise exception 'FAIL 2b: the number of workers was saved without crew licensed';
  exception when check_violation then null;
  end;
  -- 3. 0 or 201 workers: refused.
  begin
    perform public.save_pre_work_inspection(base || '{"crew_licensed":true,"worker_count":0}'::jsonb, '[]'::jsonb);
    raise exception 'FAIL 3a: 0 workers was saved';
  exception when check_violation then null;
  end;
  begin
    perform public.save_pre_work_inspection(base || '{"crew_licensed":true,"worker_count":201}'::jsonb, '[]'::jsonb);
    raise exception 'FAIL 3b: 201 workers was saved';
  exception when check_violation then null;
  end;
  -- 4. A replaced box takes the whole save with it.
  begin
    perform public.save_pre_work_inspection(base || '{"crew_licensed":true,"worker_count":4}'::jsonb,
      '[{"item":"decon_unit","result":"ok","note":null,"label_shown":"Decon unit built, with signage"}]'::jsonb);
    raise exception 'FAIL 4a: a replaced box was saved on a new inspection';
  exception when check_violation then null;
  end;
  if exists (select 1 from public.pre_work_inspections) then raise exception 'FAIL 4b: the inspection was kept without its boxes'; end if;
  -- 5. Crew not licensed (flagged, not blocked) with the new boxes: saved as entered.
  perform public.save_pre_work_inspection(base || '{"crew_licensed":false,"worker_count":6}'::jsonb, boxes);
  if (select crew_licensed from public.pre_work_inspections) is distinct from false
     or (select worker_count from public.pre_work_inspections) <> 6 then
    raise exception 'FAIL 5a: the crew was not saved as entered';
  end if;
  if (select count(*) from public.pre_work_inspection_items) <> 9 then raise exception 'FAIL 5b: the new boxes were not all saved'; end if;
end $$;

-- 6. The reviewer sees the crew.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select worker_count from public.pre_work_inspections) is distinct from 6 then raise exception 'FAIL 6: the reviewer could not see the crew'; end if;
end $$;

reset role;
select 'pre_work_checklist: all checks passed' as result;

rollback;
