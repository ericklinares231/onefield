-- Spoken notes (migration 20261231000040): a tech saves a spoken note and the office
-- sees it marked spoken; only notes can be spoken; a saved entry's mark can't be changed.
-- Runs inside a transaction and rolls back. Cast (all invented): Admin A, Tech T.
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c0', 'admin.spoken@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'tech.spoken@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f0c0', 'Spoken Firm (test)');
insert into public.memberships (firm_id, user_id, role, active) values
  ('00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000c0', 'admin', true),
  ('00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000c1', 'tech', true);
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by)
  values ('00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-00000000f0c0', 'asbestos_monitoring', 'Test Client', '1 Test Way', 'MD', '00000000-0000-0000-0000-0000000000c0');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by)
  values ('00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c0');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at)
  values ('00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000c1', now() - interval '1 hour');

-- 1. The tech saves a spoken note and a typed one.
insert into public.visit_log (id, firm_id, job_id, visit_id, kind, at, body, spoken) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000e0', 'note', now(), 'Met the supervisor at the front door.', true);
insert into public.visit_log (id, firm_id, job_id, visit_id, kind, at, body) values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000e0', 'note', now(), 'Typed note.');

-- 2. Only a note can be spoken.
do $$ begin
  begin
    insert into public.visit_log (firm_id, job_id, visit_id, kind, at, body, spoken) values
      ('00000000-0000-0000-0000-00000000f0c0', '00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000e0', 'arrival', now(), 'Checked in on site.', true);
    raise exception 'FAIL 2: an arrival line was saved as spoken';
  exception when check_violation then null;
  end;
end $$;

-- 3. The mark can't be changed after saving (the log is add-only).
do $$ begin
  begin
    update public.visit_log set spoken = false where id = '00000000-0000-0000-0000-0000000000e1';
    raise exception 'FAIL 3: a spoken mark was changed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. The admin sees the spoken note marked, and the typed one not.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c0","role":"authenticated"}', true);
do $$ begin
  if not (select spoken from public.visit_log where id = '00000000-0000-0000-0000-0000000000e1') then raise exception 'FAIL 4a: the spoken note is not marked'; end if;
  if (select spoken from public.visit_log where id = '00000000-0000-0000-0000-0000000000e2') then raise exception 'FAIL 4b: a typed note is marked spoken'; end if;
end $$;
reset role;

select 'spoken_notes: 4 of 4 passed' as result;
rollback;
