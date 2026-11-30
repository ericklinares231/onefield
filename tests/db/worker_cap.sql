-- New worker cap test: a tech adds at most 10 new workers on one job in any
-- 24 hours; the 11th is refused (code OF001); at the limit a typed worker that
-- would match is refused the same way (no guessing); picking an existing
-- worker from the list still works; another tech has their own count; workers
-- added more than 24 hours ago don't count.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented): as in worker_identity.sql.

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

-- Both techs check in.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', '2026-10-03 13:00:00+00');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a3', '2026-10-03 13:00:00+00');

-- 1. Tech One adds 10 new workers; the 11th is refused.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
declare got uuid;
begin
  for i in 1..10 loop
    got := public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a151', 'JE', lpad(to_hex(i), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
  end loop;
  if (select count(*) from public.job_workers) <> 10 then raise exception 'FAIL 1a: 10 new workers were not all added'; end if;
  begin
    perform public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a151', 'JE', lpad(to_hex(11), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
    raise exception 'FAIL 1b: an 11th new worker was added';
  exception when sqlstate 'OF001' then null;
  end;
  -- A direct insert is refused the same way.
  begin
    insert into public.job_workers (id, firm_id, job_id, visit_id, number, initials, match_hash)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 1, 'JE', lpad(to_hex(12), 64, '0'));
    raise exception 'FAIL 1c: an 11th new worker was inserted directly';
  exception when sqlstate 'OF001' then null;
  end;
  -- 2. At the limit, a typed worker that would match gets the same refusal as
  -- one that wouldn't, so a guess can't be checked.
  begin
    perform public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a151', 'JE', lpad(to_hex(3), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
    raise exception 'FAIL 2: at the limit, a matching typed worker was answered differently';
  exception when sqlstate 'OF001' then null;
  end;
  if (select count(*) from public.job_workers) <> 10 then raise exception 'FAIL 2b: a worker was added at the limit'; end if;
end $$;

-- 3. At the limit, Tech One can still pick an existing worker from the list for a personal sample.
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location,
                                utc_offset_minutes, flow_pre_lpm, started_at, worker_id)
select '00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-01', 'BZ', 'personal', 'PCM', 'Worker breathing zone',
       -240, 2.5, '2026-10-03 13:10:00+00', w.id
from public.job_workers w where w.match_hash = lpad(to_hex(1), 64, '0');

-- 4. Tech Two has their own count.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  perform public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a152', 'KL', lpad(to_hex(21), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
  if (select count(*) from public.job_workers) <> 11 then raise exception 'FAIL 4: another tech was blocked by Tech One''s count'; end if;
end $$;

-- 5. Workers added more than 24 hours ago don't count.
reset role;
update public.job_workers set created_at = now() - interval '25 hours'
where created_by = '00000000-0000-0000-0000-0000000000a2' and match_hash in (lpad(to_hex(1), 64, '0'), lpad(to_hex(2), 64, '0'));
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  perform public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a151', 'JE', lpad(to_hex(31), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
  perform public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a151', 'JE', lpad(to_hex(32), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
  begin
    perform public.add_job_worker(gen_random_uuid(), '00000000-0000-0000-0000-00000000a151', 'JE', lpad(to_hex(33), 64, '0'), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
    raise exception 'FAIL 5b: the limit was not reached again after two older workers dropped out';
  exception when sqlstate 'OF001' then null;
  end;
end $$;

reset role;
select 'worker_cap: all checks passed' as result;

rollback;
