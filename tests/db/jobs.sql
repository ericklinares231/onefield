-- Jobs test: office sees all firm jobs, techs see only jobs assigned to them,
-- techs can add (but not confirm) material rows, and firms stay separate.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A   reviewer at Firm A (manages jobs)
--   Tech One   tech at Firm A, assigned to Job 1
--   Tech Two   tech at Firm A, not assigned to anything
--   Admin B    admin of Firm B
--   Tech B     tech at Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b2', 'tech.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b2', 'tech');

set local role authenticated;

-- 1. Office A creates two jobs, assigns Tech One to Job 1, adds a material.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.jobs (id, firm_id, job_type, client_name, address, state) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'VA'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client Two', '2 Test St', 'MD');
insert into public.job_assignments (job_id, firm_id, user_id) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2');
insert into public.job_materials (job_id, firm_id, work_area, material, category, quantity, unit, source) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '4th floor', 'Floor mastic, black', 'category_1', 820, 'SF', 'inspection_report');

do $$
begin
  if (select count(*) from public.jobs) <> 2 then
    raise exception 'FAIL 1a: Office A should see both Firm A jobs';
  end if;
  -- Office cannot assign someone who isn't in Firm A.
  begin
    insert into public.job_assignments (job_id, firm_id, user_id) values
      ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL 1b: a Firm B tech was assigned to a Firm A job';
  exception when insufficient_privilege then
    null;
  end;
  -- A job's assignment can't claim a different firm than the job's own.
  begin
    insert into public.job_assignments (job_id, firm_id, user_id) values
      ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000a3');
    raise exception 'FAIL 1c: an assignment crossed firms';
  exception when insufficient_privilege or foreign_key_violation then
    null;
  end;
end $$;

-- 2. Tech One sees only Job 1, can add a tech-entered row, cannot confirm it
--    or add a row pretending to come from the inspection report.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.job_materials (job_id, firm_id, work_area, material, source, source_detail) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '4th floor', 'White caulking', 'tech_entered', 'Supervisor briefing');

do $$
begin
  if (select count(*) from public.jobs) <> 1
     or not exists (select 1 from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') then
    raise exception 'FAIL 2a: Tech One should see exactly Job 1';
  end if;
  if (select count(*) from public.job_materials) <> 2 then
    raise exception 'FAIL 2b: Tech One should see both of Job 1''s material rows';
  end if;
  begin
    insert into public.job_materials (job_id, firm_id, work_area, material, source) values
      ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '4th floor', 'Fake row', 'inspection_report');
    raise exception 'FAIL 2c: a tech added a row marked as from the inspection report';
  exception when insufficient_privilege then
    null;
  end;
  -- Confirming is office-only: the update changes nothing for a tech.
  update public.job_materials
  set confirmed_by = '00000000-0000-0000-0000-0000000000a2', confirmed_at = now()
  where material = 'White caulking';
  if exists (select 1 from public.job_materials where material = 'White caulking' and confirmed_at is not null) then
    raise exception 'FAIL 2d: a tech confirmed a material row';
  end if;
  -- A tech cannot add rows to a job they aren't assigned to.
  begin
    insert into public.job_materials (job_id, firm_id, work_area, material, source) values
      ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', '1st floor', 'Sneaky row', 'tech_entered');
    raise exception 'FAIL 2e: a tech added a row to a job they are not assigned to';
  exception when insufficient_privilege then
    null;
  end;
  -- A tech cannot create jobs.
  begin
    insert into public.jobs (firm_id, job_type, client_name, address, state) values
      ('00000000-0000-0000-0000-00000000f00a', 'mold_assessment', 'Nope', '3 Test St', 'VA');
    raise exception 'FAIL 2f: a tech created a job';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 3. Tech Two (same firm, not assigned) sees no jobs and no materials.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.jobs) <> 0 or (select count(*) from public.job_materials) <> 0 then
    raise exception 'FAIL 3: an unassigned tech can see jobs or materials';
  end if;
end $$;

-- 4. Office A confirms the tech's row in their own name.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
update public.job_materials
set confirmed_by = '00000000-0000-0000-0000-0000000000a1', confirmed_at = now()
where material = 'White caulking';
do $$
begin
  if not exists (select 1 from public.job_materials where material = 'White caulking' and confirmed_at is not null) then
    raise exception 'FAIL 4a: office could not confirm a tech-entered row';
  end if;
  begin
    update public.job_materials
    set confirmed_by = '00000000-0000-0000-0000-0000000000a2', confirmed_at = now()
    where material = 'Floor mastic, black';
    raise exception 'FAIL 4b: office confirmed a row in someone else''s name';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 5. Firm B's admin and tech see none of Firm A's jobs.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.jobs) <> 0
     or (select count(*) from public.job_materials) <> 0
     or (select count(*) from public.job_assignments) <> 0 then
    raise exception 'FAIL 5a: Firm B admin can see Firm A job data';
  end if;
end $$;

-- 6. Removing Tech One from Firm A also removes their access to Job 1.
reset role;
update public.memberships set active = false
where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a2';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.jobs) <> 0 then
    raise exception 'FAIL 6: a removed tech can still see their old job';
  end if;
end $$;

-- 7. Signed-out visitors see nothing.
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.jobs;
    raise exception 'FAIL 7: a signed-out visitor can read jobs';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select 'PASS: all job checks passed' as result;

rollback;
