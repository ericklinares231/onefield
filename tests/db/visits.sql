-- Visits test: an assigned tech checks in, adds log lines and checks out;
-- nobody else can; log lines can't be changed; one open visit per person;
-- office sees visits; only admins read the save log; a job with a visit can't
-- be deleted.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Admin A    admin of Firm A
--   Office A   reviewer at Firm A
--   Tech One   tech at Firm A, assigned to Job 1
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

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'VA', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client Two', '2 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1');

set local role authenticated;

-- 1. Tech One checks in on Job 1 and adds lines; the server stamps its own time.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at, checked_in_saved_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '2 hours', '2000-01-01');
insert into public.visit_log (firm_id, job_id, visit_id, kind, at, body) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
   'arrival', now() - interval '2 hours', 'Arrived on site');
insert into public.save_attempts (firm_id, job_id, action, ok, device_online, tried_at) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', 'check-in', true, true, now());

do $$
begin
  if (select checked_in_saved_at from public.visits) < now() - interval '1 minute' then
    raise exception 'FAIL 1a: the server did not stamp its own save time';
  end if;
  -- A second open visit (even on another job) is refused.
  begin
    insert into public.visits (firm_id, job_id, user_id, checked_in_at) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-0000000000a2', now());
    raise exception 'FAIL 1b: a tech was checked in at two places';
  exception when unique_violation then
    null;
  end;
  -- Log lines can't be edited or deleted.
  begin
    update public.visit_log set body = 'changed';
    raise exception 'FAIL 1c: a log line was edited';
  exception when insufficient_privilege then
    null;
  end;
  begin
    delete from public.visit_log;
    raise exception 'FAIL 1d: a log line was deleted';
  exception when insufficient_privilege then
    null;
  end;
  -- "Entered later" needs a reason.
  begin
    insert into public.visit_log (firm_id, job_id, visit_id, kind, at, body, entered_later) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'note', now(), 'Forgot this one', true);
    raise exception 'FAIL 1e: an entered-later line had no reason';
  exception when check_violation then
    null;
  end;
  -- The tech can't read the save log.
  if (select count(*) from public.save_attempts) <> 0 then
    raise exception 'FAIL 1f: a tech can read the save log';
  end if;
end $$;

-- 2. Tech Two (not assigned) can't check in or write to Tech One's visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.visits (firm_id, job_id, user_id, checked_in_at) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a3', now());
    raise exception 'FAIL 2a: an unassigned tech checked in';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.visit_log (firm_id, job_id, visit_id, kind, at, body) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'note', now(), 'Sneaky line');
    raise exception 'FAIL 2b: someone wrote into another tech''s visit';
  exception when insufficient_privilege then
    null;
  end;
  if (select count(*) from public.visits) <> 0 or (select count(*) from public.visit_log) <> 0 then
    raise exception 'FAIL 2c: a tech can see another tech''s visit';
  end if;
end $$;

-- 3. Office sees the visit and log but can't read the save log (reviewer) or write lines.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visits) <> 1 or (select count(*) from public.visit_log) <> 1 then
    raise exception 'FAIL 3a: office can''t see the firm''s visits';
  end if;
  if (select count(*) from public.save_attempts) <> 0 then
    raise exception 'FAIL 3b: a reviewer can read the save log';
  end if;
  begin
    insert into public.visit_log (firm_id, job_id, visit_id, kind, at, body) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'note', now(), 'Office line');
    raise exception 'FAIL 3c: office wrote into a tech''s visit';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 4. Admin A reads the save log and can't delete a job that has a visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.save_attempts) <> 1 then
    raise exception 'FAIL 4a: the admin can''t read the save log';
  end if;
  begin
    delete from public.jobs where id = '00000000-0000-0000-0000-0000000010b1';
    raise exception 'FAIL 4b: a job with field work was deleted';
  exception when foreign_key_violation then
    null;
  end;
end $$;

-- 5. Admin B sees nothing of Firm A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visits) + (select count(*) from public.visit_log) + (select count(*) from public.save_attempts) <> 0 then
    raise exception 'FAIL 5: Firm B can see Firm A field data';
  end if;
end $$;

-- 6. Tech One checks out (entered later, with a reason); then the visit is closed.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
update public.visits
  set checked_out_at = now() - interval '30 minutes', checked_out_saved_at = now(),
      checkout_entered_later = true, checkout_reason = 'Forgot to tap Check out'
  where id = '00000000-0000-0000-0000-00000000a151';
do $$
begin
  if (select checked_out_at from public.visits) is null then
    raise exception 'FAIL 6a: the tech could not check out';
  end if;
  begin
    insert into public.visit_log (firm_id, job_id, visit_id, kind, at, body) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'note', now(), 'After leaving');
    raise exception 'FAIL 6b: a line was added to a closed visit';
  exception when insufficient_privilege then
    null;
  end;
  -- Now Tech One can check in again (on Job 2).
  insert into public.visits (firm_id, job_id, user_id, checked_in_at) values
    ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-0000000000a2', now());
end $$;

-- 7. A complete job takes no new visits.
reset role;
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where checked_out_at is null;
update public.jobs set status = 'complete' where id = '00000000-0000-0000-0000-0000000010b1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.visits (firm_id, job_id, user_id, checked_in_at) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a2', now());
    raise exception 'FAIL 7: checked in on a complete job';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select 'PASS: all visit checks passed' as result;

rollback;
