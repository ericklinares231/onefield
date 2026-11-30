-- Worker identity test (air samples step 4): a tech adds a worker (found again
-- by the same hash) and can't read the identity back; identities are only
-- encrypted text; personal and excursion samples name their worker, others
-- don't; unassigned techs and other firms see nothing; reviewers read
-- identities and log views; only admins see the log and set the deletion
-- schedule; the daily deletion removes only what's due and keeps the samples.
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

-- 1. Tech One adds a worker on their open visit; the same hash again finds the same worker.
do $$
declare got uuid;
begin
  got := public.add_job_worker('00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-00000000a151', 'JE', repeat('a', 64), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
  if got <> '00000000-0000-0000-0000-0000000008a1' then raise exception 'FAIL 1a: the new worker id was not returned'; end if;
  got := public.add_job_worker('00000000-0000-0000-0000-0000000008a2', '00000000-0000-0000-0000-00000000a151', 'JE', repeat('a', 64), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
  if got <> '00000000-0000-0000-0000-0000000008a1' then raise exception 'FAIL 1b: the same worker was not found again'; end if;
  if (select count(*) from public.job_workers) <> 1 then raise exception 'FAIL 1c: the same worker was added twice'; end if;
  if (select number from public.job_workers where id = '00000000-0000-0000-0000-0000000008a1') <> 1 then raise exception 'FAIL 1d: the worker was not numbered 1'; end if;
  -- 2. ...but can't read the identity back, change it or delete it.
  if (select count(*) from public.job_worker_identities) <> 0 then raise exception 'FAIL 2a: a tech read a worker identity'; end if;
  begin
    update public.job_worker_identities set key_id = 'k2';
    raise exception 'FAIL 2b: an identity could be changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.job_worker_identities;
    raise exception 'FAIL 2c: an identity could be deleted';
  exception when insufficient_privilege then null;
  end;
  -- A plain-text value is refused by the database itself.
  begin
    insert into public.job_worker_identities (worker_id, firm_id, name_enc, last4_enc, key_id)
    values ('00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-00000000f00a', 'Jordan Example', '0427', 'k1');
    raise exception 'FAIL 2d: an unencrypted identity was accepted';
  exception when check_violation or unique_violation then null;
  end;
end $$;

-- 3. Personal and excursion samples name their worker; no other sample does.
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location,
                                utc_offset_minutes, flow_pre_lpm, started_at, worker_id) values
  ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-01', 'BZ', 'personal', 'PCM', 'Worker breathing zone',
   -240, 2.5, now() - interval '1 hour', '00000000-0000-0000-0000-0000000008a1');
do $$
begin
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, started_at)
    values ('00000000-0000-0000-0000-0000000005b2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-02', 'EX', 'excursion', 'PCM', 'Worker', -240, 2.5, now() - interval '1 hour');
    raise exception 'FAIL 3a: an excursion sample without a worker was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes, flow_pre_lpm, started_at, worker_id)
    values ('00000000-0000-0000-0000-0000000005b3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-03', 'EV', 'area', 'PCM', 'Decon', -240, 12.0, now() - interval '1 hour', '00000000-0000-0000-0000-0000000008a1');
    raise exception 'FAIL 3b: an area sample naming a worker was accepted';
  exception when check_violation then null;
  end;
  -- The worker can't be changed on a saved sample.
  begin
    update public.air_samples set worker_id = null where id = '00000000-0000-0000-0000-0000000005b1';
    raise exception 'FAIL 3c: a sample''s worker could be changed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 3d. A BZ sample saved before this change (no worker) stays valid and can still be stopped.
reset role;
set local session_replication_role = replica;
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location,
                                utc_offset_minutes, flow_pre_lpm, started_at, start_saved_at, created_by) values
  ('00000000-0000-0000-0000-0000000005b4', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
   'Basement bedroom', '100326-04', 'BZ', 'personal', 'PCM', 'Older sample', -240, 2.5, now() - interval '2 hours', now(), '00000000-0000-0000-0000-0000000000a2');
set local session_replication_role = origin;
set local role authenticated;
update public.air_samples set stopped_at = now() - interval '30 minutes', flow_post_lpm = 2.5 where id = '00000000-0000-0000-0000-0000000005b4';
do $$
begin
  if (select stopped_at from public.air_samples where id = '00000000-0000-0000-0000-0000000005b4') is null then raise exception 'FAIL 3d: an older BZ sample could not be stopped'; end if;
end $$;

-- 4. Tech Two (same firm, not assigned) sees no workers and can't add one to Tech One's visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.job_workers) <> 0 then raise exception 'FAIL 4a: an unassigned tech saw the job''s workers'; end if;
  begin
    perform public.add_job_worker('00000000-0000-0000-0000-0000000008a3', '00000000-0000-0000-0000-00000000a151', 'XX', repeat('b', 64), 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1');
    raise exception 'FAIL 4b: another tech added a worker to someone else''s visit';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. Office A (reviewer) reads the identity and logs the view; can't read the log or change it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.worker_identity_views (firm_id, worker_id, viewed_at) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000008a1', '2020-01-01');
do $$
begin
  if (select count(*) from public.job_worker_identities) <> 1 then raise exception 'FAIL 5a: the reviewer could not read the identity'; end if;
  if (select count(*) from public.worker_identity_views) <> 0 then raise exception 'FAIL 5b: a reviewer read the view log (admins only)'; end if;
  begin
    insert into public.worker_identity_views (firm_id, worker_id, viewed_by) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-0000000000a0');
    raise exception 'FAIL 5c: a view was logged under someone else''s name';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.worker_data_rules (firm_id, delete_after_months) values ('00000000-0000-0000-0000-00000000f00a', 1);
    raise exception 'FAIL 5d: a reviewer set the deletion schedule';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. Admin A sees the view log (server time), can't change or delete it, and sets "keep".
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.worker_data_rules (firm_id, delete_after_months) values ('00000000-0000-0000-0000-00000000f00a', null);
do $$
begin
  if (select count(*) from public.worker_identity_views) <> 1 then raise exception 'FAIL 6a: the admin could not see the view log'; end if;
  if (select viewed_at from public.worker_identity_views limit 1) < now() - interval '1 minute' then raise exception 'FAIL 6b: the view time was not the server''s'; end if;
  begin
    delete from public.worker_identity_views;
    raise exception 'FAIL 6c: the view log could be deleted';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.worker_data_rules set delete_after_months = 1;
    raise exception 'FAIL 6d: a schedule version could be changed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 7. Admin B (other firm) sees nothing of Firm A's workers, identities or log, and can't log a view.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.job_workers) + (select count(*) from public.job_worker_identities)
     + (select count(*) from public.worker_identity_views) + (select count(*) from public.worker_data_rules) <> 0 then
    raise exception 'FAIL 7a: another firm saw worker data';
  end if;
  begin
    insert into public.worker_identity_views (firm_id, worker_id) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000008a1');
    raise exception 'FAIL 7b: another firm logged a view';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 8. The deletion schedule (run as the database, like the daily job).
reset role;
update public.visits set checked_out_at = now() where id = '00000000-0000-0000-0000-00000000a151';
update public.jobs set status = 'complete' where id = '00000000-0000-0000-0000-0000000010b1';
do $$
begin
  if (select completed_at from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') < now() - interval '1 minute' then raise exception 'FAIL 8a: completed_at was not stamped'; end if;
end $$;
-- Pretend the job was completed 2 months ago (the trigger keeps the real time otherwise).
set local session_replication_role = replica;
update public.jobs set completed_at = now() - interval '2 months' where id = '00000000-0000-0000-0000-0000000010b1';
set local session_replication_role = origin;
do $$ begin if (select completed_at from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') > now() - interval '1 month' then raise exception 'FAIL 8a2: the backdate did not take'; end if; end $$;
do $$
begin
  -- "Keep": nothing is deleted.
  if private.delete_due_worker_identities() <> 0 then raise exception 'FAIL 8b: an identity was deleted while the firm keeps them'; end if;
end $$;
insert into public.worker_data_rules (firm_id, delete_after_months, saved_by) values ('00000000-0000-0000-0000-00000000f00a', 3, '00000000-0000-0000-0000-0000000000a0');
do $$
begin
  -- 3 months: not due yet.
  if private.delete_due_worker_identities() <> 0 then raise exception 'FAIL 8c: an identity was deleted before it was due'; end if;
end $$;
insert into public.worker_data_rules (firm_id, delete_after_months, saved_by) values ('00000000-0000-0000-0000-00000000f00a', 1, '00000000-0000-0000-0000-0000000000a0');
do $$
begin
  if private.delete_due_worker_identities() <> 1 then raise exception 'FAIL 8d: the due identity was not deleted'; end if;
  if exists (select 1 from public.job_worker_identities where worker_id = '00000000-0000-0000-0000-0000000008a1') then raise exception 'FAIL 8e: the identity is still there'; end if;
  if (select identity_deleted_at from public.job_workers where id = '00000000-0000-0000-0000-0000000008a1') is null then raise exception 'FAIL 8f: the deletion was not recorded'; end if;
  if not exists (select 1 from public.air_samples where worker_id = '00000000-0000-0000-0000-0000000008a1') then raise exception 'FAIL 8g: the sample was deleted too'; end if;
  if private.delete_due_worker_identities() <> 0 then raise exception 'FAIL 8h: a second run deleted again'; end if;
end $$;
-- Reopening the job clears completed_at.
update public.jobs set status = 'active' where id = '00000000-0000-0000-0000-0000000010b1';
do $$
begin
  if (select completed_at from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') is not null then raise exception 'FAIL 8i: completed_at stayed after reopening'; end if;
end $$;

select 'worker_identity: all checks passed' as result;
rollback;
