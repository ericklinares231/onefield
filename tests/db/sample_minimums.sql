-- Sampling minimums test (air samples step 3): a new firm starts with no
-- minimums (never another firm's); only admins save a new version, stamped with the server's time and
-- their own name; versions never change; the tech records today's work and
-- changes a minimum only on their own open visit, with a reason; unassigned
-- techs and other firms see nothing; nothing is changed or deleted.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented): as in air_samples.sql.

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

-- 0. A new firm starts with no minimums. (Firm A then gets a first version,
-- saved here as the database owner, so the rest of the test has one.)
do $$
begin
  if (select count(*) from public.sample_minimums where firm_id in ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-00000000f00b')) <> 0 then
    raise exception 'FAIL 0: a new firm was given minimums nobody chose';
  end if;
end $$;
insert into public.sample_minimums
  (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_at)
values ('00000000-0000-0000-0000-00000000f00a', 2, 2, 2, 3, 4, 1, now() - interval '1 day');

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

-- 1. Tech One records today's work and changes a minimum on their open visit.
insert into public.work_area_activities (id, firm_id, job_id, visit_id, work_area, prep, abatement, clearance, saved_at) values
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', true, false, false, '2020-01-01');
insert into public.minimum_changes (id, firm_id, job_id, visit_id, work_area, rule, minimum, applies_to, reason) values
  ('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 'prep_background', 1, 'job', 'Small room, IH''s call');

do $$
begin
  if (select saved_at from public.work_area_activities where id = '00000000-0000-0000-0000-0000000007a1') < now() - interval '1 minute' then
    raise exception 'FAIL 1a: the server did not stamp its own save time';
  end if;
  -- No work tapped, an unknown rule, a blank reason, a 0-sample clearance... the rules refuse them.
  begin
    insert into public.work_area_activities (id, firm_id, job_id, visit_id, work_area, prep, abatement, clearance) values
      ('00000000-0000-0000-0000-0000000007a2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', false, false, false);
    raise exception 'FAIL 1b: today''s work with nothing tapped was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.minimum_changes (id, firm_id, job_id, visit_id, work_area, rule, minimum, applies_to, reason) values
      ('00000000-0000-0000-0000-0000000007c2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 'made_up', 1, 'job', 'why');
    raise exception 'FAIL 1c: an unknown rule was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.minimum_changes (id, firm_id, job_id, visit_id, work_area, rule, minimum, applies_to, reason) values
      ('00000000-0000-0000-0000-0000000007c3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 'abatement_area', 1, 'today', '   ');
    raise exception 'FAIL 1d: a change without a reason was accepted';
  exception when check_violation then null;
  end;
  -- Nothing is changed or deleted.
  begin
    update public.work_area_activities set prep = false where id = '00000000-0000-0000-0000-0000000007a1';
    raise exception 'FAIL 1e: today''s work could be changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.minimum_changes where id = '00000000-0000-0000-0000-0000000007c1';
    raise exception 'FAIL 1f: a minimum change could be deleted';
  exception when insufficient_privilege then null;
  end;
  -- A tech can't change the firm's minimums.
  begin
    insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by)
    values ('00000000-0000-0000-0000-00000000f00a', 0, 0, 1, 1, 1, 0, '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 1g: a tech changed the firm''s minimums';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.sample_minimums) <> 1 then raise exception 'FAIL 1h: a member did not see the firm''s minimums'; end if;
end $$;

-- 2. Tech Two (same firm, not assigned) can't add to Tech One's visit or see the job's answers.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.work_area_activities (id, firm_id, job_id, visit_id, work_area, prep, abatement, clearance) values
      ('00000000-0000-0000-0000-0000000007a3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', false, true, false);
    raise exception 'FAIL 2a: another tech recorded today''s work on someone else''s visit';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.minimum_changes (id, firm_id, job_id, visit_id, work_area, rule, minimum, applies_to, reason) values
      ('00000000-0000-0000-0000-0000000007c4', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', 'clearance', 1, 'job', 'made up');
    raise exception 'FAIL 2b: another tech changed a minimum on someone else''s visit';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.work_area_activities) <> 0 then raise exception 'FAIL 2c: an unassigned tech saw today''s work'; end if;
  if (select count(*) from public.minimum_changes) <> 0 then raise exception 'FAIL 2d: an unassigned tech saw the minimum changes'; end if;
end $$;

-- 3. Office A (reviewer) sees the answers and changes, but can't change the firm's minimums or add answers.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.work_area_activities) <> 1 then raise exception 'FAIL 3a: the reviewer did not see today''s work'; end if;
  if (select count(*) from public.minimum_changes) <> 1 then raise exception 'FAIL 3b: the reviewer did not see the minimum change'; end if;
  begin
    insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by)
    values ('00000000-0000-0000-0000-00000000f00a', 0, 0, 1, 1, 1, 0, '00000000-0000-0000-0000-0000000000a1');
    raise exception 'FAIL 3c: a reviewer changed the firm''s minimums';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.work_area_activities (id, firm_id, job_id, visit_id, work_area, prep, abatement, clearance) values
      ('00000000-0000-0000-0000-0000000007a4', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', false, true, false);
    raise exception 'FAIL 3d: the office added to a tech''s visit';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. Admin A saves a new version (time stamped by the server); can't save it as someone else or change old ones.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by, saved_at)
values ('00000000-0000-0000-0000-00000000f00a', 3, 2, 2, 3, 4, 1, '00000000-0000-0000-0000-0000000000a0', '2020-01-01');
do $$
begin
  if (select saved_at from public.sample_minimums where firm_id = '00000000-0000-0000-0000-00000000f00a' and prep_background = 3) < now() - interval '1 minute' then
    raise exception 'FAIL 4a: an admin''s version was not stamped with the server''s time';
  end if;
  begin
    insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by)
    values ('00000000-0000-0000-0000-00000000f00a', 0, 0, 1, 1, 1, 0, '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 4b: a version was saved under someone else''s name';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by)
    values ('00000000-0000-0000-0000-00000000f00a', 0, 0, 1, 1, 1, 0, null);
    raise exception 'FAIL 4c: a version was saved as the starting defaults';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.sample_minimums set prep_background = 0 where firm_id = '00000000-0000-0000-0000-00000000f00a';
    raise exception 'FAIL 4d: a version could be changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.sample_minimums where firm_id = '00000000-0000-0000-0000-00000000f00a';
    raise exception 'FAIL 4e: a version could be deleted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by)
    values ('00000000-0000-0000-0000-00000000f00a', 2, 2, 0, 3, 4, 1, '00000000-0000-0000-0000-0000000000a0');
    raise exception 'FAIL 4f: a clearance minimum of 0 was accepted';
  exception when check_violation then null;
  end;
end $$;

-- 5. Admin B (other firm) sees none of Firm A's minimums, answers or changes, and can't change them.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.sample_minimums where firm_id = '00000000-0000-0000-0000-00000000f00a') <> 0 then raise exception 'FAIL 5a: another firm saw the minimums'; end if;
  if (select count(*) from public.work_area_activities) <> 0 then raise exception 'FAIL 5b: another firm saw today''s work'; end if;
  if (select count(*) from public.minimum_changes) <> 0 then raise exception 'FAIL 5c: another firm saw the changes'; end if;
  begin
    insert into public.sample_minimums (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_by)
    values ('00000000-0000-0000-0000-00000000f00a', 0, 0, 1, 1, 1, 0, '00000000-0000-0000-0000-0000000000b1');
    raise exception 'FAIL 5d: another firm changed the minimums';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. After check-out, Tech One can't add today's work or change a minimum.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
update public.visits set checked_out_at = now() where id = '00000000-0000-0000-0000-00000000a151';
do $$
begin
  begin
    insert into public.work_area_activities (id, firm_id, job_id, visit_id, work_area, prep, abatement, clearance) values
      ('00000000-0000-0000-0000-0000000007a5', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', false, true, false);
    raise exception 'FAIL 6a: today''s work was added after check-out';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'sample_minimums: all checks passed' as result;
rollback;
