-- Quick job test: the office creates a job, its material rows and the tech's
-- assignment in one go; rows are labelled quick_job, keep the typed line and
-- stay unconfirmed; techs and other firms can't create one; and when any part
-- is refused (a person outside the firm, a quantity without a unit) nothing
-- at all is saved.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A   reviewer at Firm A
--   Tech One   tech at Firm A
--   Admin B    admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

set local role authenticated;

-- 1. Office A creates a quick job with two rows and assigns Tech One.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select public.create_quick_job(
  '00000000-0000-0000-0000-00000000f00a',
  '{"job_type":"asbestos_monitoring","client_name":"Client One","job_number":"","address":"1 Test St, Laurel, MD 20707","state":"MD"}'::jsonb,
  '[{"work_area":"Exterior","material":"Stucco","locations":"exterior wall","quantity":null,"unit":null,"source_detail":"Remove stucco on exterior wall, 1 Test St"},
    {"work_area":"Exterior","material":"Caulk","locations":"windows","quantity":720,"unit":"LF","source_detail":"Remove stucco on exterior wall, 1 Test St"}]'::jsonb,
  '00000000-0000-0000-0000-0000000000a2'
);

do $$
begin
  if (select count(*) from public.jobs) <> 1 then
    raise exception 'FAIL 1a: the job was not created';
  end if;
  if (select count(*) from public.job_materials where source = 'quick_job' and confirmed_at is null
        and source_detail like 'Remove stucco%' and created_by = '00000000-0000-0000-0000-0000000000a1') <> 2 then
    raise exception 'FAIL 1b: the rows are not quick_job, unconfirmed, with the typed line';
  end if;
  if (select count(*) from public.job_assignments where user_id = '00000000-0000-0000-0000-0000000000a2') <> 1 then
    raise exception 'FAIL 1c: the tech was not assigned';
  end if;
  if (select created_by from public.jobs) <> '00000000-0000-0000-0000-0000000000a1' then
    raise exception 'FAIL 1d: the job does not record who created it';
  end if;

  -- 2. All or nothing: assigning someone outside the firm saves nothing.
  begin
    perform public.create_quick_job(
      '00000000-0000-0000-0000-00000000f00a',
      '{"job_type":"asbestos_monitoring","client_name":"Client Two","job_number":"","address":"2 Test St","state":"MD"}'::jsonb,
      '[{"work_area":"Roof","material":"Roofing","locations":null,"quantity":null,"unit":null,"source_detail":"roofing"}]'::jsonb,
      '00000000-0000-0000-0000-0000000000b1'
    );
    raise exception 'FAIL 2a: someone outside the firm was assigned';
  exception when insufficient_privilege then
    null;
  end;
  -- ...and a quantity without a unit saves nothing either.
  begin
    perform public.create_quick_job(
      '00000000-0000-0000-0000-00000000f00a',
      '{"job_type":"asbestos_monitoring","client_name":"Client Two","job_number":"","address":"2 Test St","state":"MD"}'::jsonb,
      '[{"work_area":"Roof","material":"Roofing","locations":null,"quantity":40,"unit":null,"source_detail":"roofing"}]'::jsonb,
      null
    );
    raise exception 'FAIL 2b: a quantity without a unit was saved';
  exception when check_violation then
    null;
  end;
  if (select count(*) from public.jobs) <> 1 or (select count(*) from public.job_materials) <> 2 then
    raise exception 'FAIL 2c: a refused quick job left a job or rows behind';
  end if;
end $$;

-- 3. A tech can't create a quick job.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.create_quick_job(
      '00000000-0000-0000-0000-00000000f00a',
      '{"job_type":"asbestos_monitoring","client_name":"Client Three","job_number":"","address":"3 Test St","state":"MD"}'::jsonb,
      '[]'::jsonb,
      null
    );
    raise exception 'FAIL 3: a tech created a job';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 4. Another firm's admin can't create one in Firm A, or see Firm A's job.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.jobs) <> 0 then
    raise exception 'FAIL 4a: another firm sees the quick job';
  end if;
  begin
    perform public.create_quick_job(
      '00000000-0000-0000-0000-00000000f00a',
      '{"job_type":"asbestos_monitoring","client_name":"Client Four","job_number":"","address":"4 Test St","state":"MD"}'::jsonb,
      '[]'::jsonb,
      null
    );
    raise exception 'FAIL 4b: another firm created a job in Firm A';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select 'PASS: all quick job checks passed' as result;

rollback;
