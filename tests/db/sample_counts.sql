-- Fiber counts test (air samples step 2): the tech who took a sample counts it
-- (also after check-out), and so can the firm's reviewer or admin; another
-- tech and another firm can't count it or see its counts; only stopped PCM
-- samples and field blanks are counted; a recount needs a reason and a first
-- count has none; counts can't be changed or deleted; the server stamps its
-- own save time.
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

-- 0. A new firm gets the 8 sample types.
do $$
begin
  if (select count(*) from public.sample_types where firm_id = '00000000-0000-0000-0000-00000000f00a') <> 8 then
    raise exception 'FAIL 0: a new firm did not get the sample-type list';
  end if;
end $$;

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

-- Samples: a stopped background (BG), a field blank (FB), a running area (EV), a stopped TEM.
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location,
                                utc_offset_minutes, flow_pre_lpm, calibrated_at, started_at) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-01', 'BG', 'background', 'PCM', 'Decon entrance',
   -240, 10.0, now() - interval '2 hours', now() - interval '2 hours'),
  ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-03', 'EV', 'area', 'PCM', 'Laundry closet',
   -240, 12.0, now() - interval '2 hours', now() - interval '2 hours'),
  ('00000000-0000-0000-0000-0000000005a4', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-04', 'EV', 'area', 'TEM', 'Hallway',
   -240, 12.0, now() - interval '2 hours', now() - interval '2 hours');
insert into public.air_samples (id, firm_id, job_id, visit_id, work_area, sample_code, sample_type, purpose, method, location, utc_offset_minutes) values
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', 'Basement bedroom', '100326-02', 'FB', 'blank', 'PCM', 'Field blank', -240);
update public.air_samples set stopped_at = now() - interval '1 hour', flow_post_lpm = 10.0
  where id in ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005a4');

-- Tech One checks out; counting is still allowed afterwards.
update public.visits set checked_out_at = now() where id = '00000000-0000-0000-0000-00000000a151';

-- 1. Tech One counts the background sample and the field blank (first counts, no reason).
insert into public.sample_counts (id, firm_id, sample_id, fibers, fields, saved_at) values
  ('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a1', 1.5, 100, '2020-01-01'),
  ('00000000-0000-0000-0000-0000000006c2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a2', 0, 100, now());

do $$
declare n integer;
begin
  if (select saved_at from public.sample_counts where id = '00000000-0000-0000-0000-0000000006c1') < now() - interval '1 minute' then
    raise exception 'FAIL 1: the server did not stamp its own save time';
  end if;

  -- 2. A recount without a reason is refused.
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields) values
      ('00000000-0000-0000-0000-0000000006c3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a1', 2, 100);
    raise exception 'FAIL 2a: a recount without a reason was accepted';
  exception when check_violation then null;
  end;

  -- 3. A running sample and a TEM sample can't be counted; a third of a fiber is refused.
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields) values
      ('00000000-0000-0000-0000-0000000006c4', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a3', 2, 100);
    raise exception 'FAIL 3a: a running sample was counted';
  exception when check_violation then null;
  end;
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields) values
      ('00000000-0000-0000-0000-0000000006c5', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a4', 2, 100);
    raise exception 'FAIL 3b: a TEM sample was counted';
  exception when check_violation then null;
  end;
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields) values
      ('00000000-0000-0000-0000-0000000006c6', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a2', 2.3, 100);
    raise exception 'FAIL 3c: 2.3 fibers was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields) values
      ('00000000-0000-0000-0000-0000000006c7', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a2', 2, 0);
    raise exception 'FAIL 3d: 0 fields was accepted';
  exception when check_violation then null;
  end;

  -- 4. Counts can't be changed or deleted.
  begin
    update public.sample_counts set fibers = 0 where id = '00000000-0000-0000-0000-0000000006c1';
    raise exception 'FAIL 4a: a count could be changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.sample_counts where id = '00000000-0000-0000-0000-0000000006c1';
    raise exception 'FAIL 4b: a count could be deleted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. Tech Two (same firm, didn't take the samples) can't count them or see the counts.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields, recount_reason) values
      ('00000000-0000-0000-0000-0000000006c8', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a1', 0, 100, 'made up');
    raise exception 'FAIL 5a: another tech counted a sample';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.sample_counts) <> 0 then raise exception 'FAIL 5b: another tech saw the counts'; end if;
end $$;

-- 6. Office A (reviewer) recounts with a reason and sees every count.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.sample_counts (id, firm_id, sample_id, fibers, fields, recount_reason) values
  ('00000000-0000-0000-0000-0000000006c9', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a1', 2, 100, 'Second analyst check');
do $$
begin
  if (select count(*) from public.sample_counts) <> 3 then raise exception 'FAIL 6: the reviewer did not see every count'; end if;
  -- ...but a reviewer can't pass a count off as someone else's.
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields, recount_reason, created_by) values
      ('00000000-0000-0000-0000-0000000006ca', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a1', 2, 100, 'again',
       '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 6b: a count was saved under someone else''s name';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 7. Admin B (other firm) can't count Firm A's samples or see the counts, even naming their own firm.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.sample_counts) <> 0 then raise exception 'FAIL 7a: another firm saw the counts'; end if;
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields, recount_reason) values
      ('00000000-0000-0000-0000-0000000006cb', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005a1', 0, 100, 'made up');
    raise exception 'FAIL 7b: another firm counted a sample';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.sample_counts (id, firm_id, sample_id, fibers, fields, recount_reason) values
      ('00000000-0000-0000-0000-0000000006cc', '00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000005a1', 0, 100, 'made up');
    raise exception 'FAIL 7c: another firm counted a sample under its own firm';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
end $$;

-- 8. Tech One sees all three counts on their own sample, including the reviewer's.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.sample_counts) <> 3 then raise exception 'FAIL 8: the tech did not see the counts of their own samples'; end if;
end $$;

reset role;
select 'sample_counts: all checks passed' as result;
rollback;
