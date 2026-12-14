-- Leaving a visit out of the final report test (migration 20261213000026). Only
-- the office, as themselves; the time is the database's; add-only (putting a
-- visit back is a new row); the job's techs see the rows; another firm sees
-- nothing and can't add one.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Reviewer R, Admin A, Tech T (assigned), Tech U, Admin B (another firm).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'reviewer.r@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.u@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b0', 'admin.b@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'), ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b0', 'admin');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0');
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a2', now() - interval '3 hours');
update public.visits set checked_out_at = now() - interval '1 hour', checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';
set local role service_role;
insert into public.user_signatures (id, user_id, method, typed_name, image_path, bytes) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000a1', 'typed', 'Reviewer R', '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-0000000005a1.png', 100);
insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash) values
  ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
   'daily_log', '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'RR', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('a', 64));
reset role;
set local role authenticated;



-- 1. A reviewer leaves the visit out; the time is the database's; add-only.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by, decided_at) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', true, 'Cancelled trip', '00000000-0000-0000-0000-0000000000a1', '2000-01-01');
do $$
begin
  if (select decided_at from public.report_visit_exclusions) < now() - interval '1 minute' then raise exception 'FAIL 1a: the sent time was kept'; end if;
  begin
    insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', true, 'Cancelled trip', '00000000-0000-0000-0000-0000000000a0');
    raise exception 'FAIL 1b: recorded as someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.report_visit_exclusions set reason = 'xyz';
    raise exception 'FAIL 1c: a row was edited';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.report_visit_exclusions;
    raise exception 'FAIL 1d: a row was deleted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', true, ' a ', '00000000-0000-0000-0000-0000000000a1');
    raise exception 'FAIL 1e: no real reason';
  exception when check_violation then null;
  end;
end $$;

-- 2. The admin puts it back (a new row).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', false, 'Work was done after all', '00000000-0000-0000-0000-0000000000a0');

-- 3. The job's tech sees the rows but can't add one.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.report_visit_exclusions) <> 2 then raise exception 'FAIL 3a: the tech can''t see them'; end if;
  begin
    insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', true, 'Cancelled trip', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 3b: a tech left a visit out';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. Another firm's admin sees nothing and can't add one (under either firm).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.report_visit_exclusions) then raise exception 'FAIL 4a: another firm saw them'; end if;
  begin
    insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', true, 'Cancelled trip', '00000000-0000-0000-0000-0000000000b0');
    raise exception 'FAIL 4b: another firm left a visit out';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.report_visit_exclusions (firm_id, job_id, visit_id, excluded, reason, decided_by) values ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', true, 'Cancelled trip', '00000000-0000-0000-0000-0000000000b0');
    raise exception 'FAIL 4c: recorded under the other firm';
  exception when foreign_key_violation then null;
  end;
end $$;

reset role;
select 'report_visit_exclusions: all checks passed' as result;

rollback;
