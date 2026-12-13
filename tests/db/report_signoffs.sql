-- Reviewer sign-off test (migration 20261213000023). Signed-in people can't
-- write signatures or sign-offs directly; only the server can, and even then
-- only a reviewer or admin of the firm (with that role), on a checked-out
-- visit, with their own signature. Who can read them.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Reviewer R, Admin A, Tech T (the visit), Tech U, Admin B (another firm).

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

-- 1. Signed-in people can't write signatures or sign-offs themselves.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.user_signatures (id, user_id, method, typed_name, image_path, bytes) values
      ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000a1', 'typed', 'Reviewer R', '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-0000000005a1.png', 100);
    raise exception 'FAIL 1a: a signature was written directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash) values
      ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'daily_log', '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'RR', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('a', 64));
    raise exception 'FAIL 1b: a sign-off was written directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. The server writes signatures; a sign-off needs the right person, role, visit and signature.
reset role;
set local role service_role;
insert into public.user_signatures (id, user_id, method, typed_name, image_path, bytes, created_at) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000a1', 'typed', 'Reviewer R', '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-0000000005a1.png', 100, '2000-01-01'),
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000000a2', 'drawn', null, '00000000-0000-0000-0000-0000000000a2/00000000-0000-0000-0000-0000000005a2.png', 100, now());
do $$
declare
  ok_row constant text := 'x';
begin
  if (select created_at from public.user_signatures where id = '00000000-0000-0000-0000-0000000005a1') < now() - interval '1 minute' then
    raise exception 'FAIL 2a: the sent created_at was kept';
  end if;
  -- the visit is still open
  begin
    insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash) values
      ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'daily_log', '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'RR', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('a', 64));
    raise exception 'FAIL 2b: an open visit was signed';
  exception when check_violation then null;
  end;
end $$;
update public.visits set checked_out_at = now() - interval '1 hour', checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';
do $$
begin
  -- a tech can't sign
  begin
    insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash) values
      ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'daily_log', '00000000-0000-0000-0000-0000000000a2', 'Tech T', 'TT', 'reviewer', '00000000-0000-0000-0000-0000000005a2', -300, '{}', repeat('a', 64));
    raise exception 'FAIL 2c: a tech signed';
  exception when insufficient_privilege then null;
  end;
  -- a reviewer recorded as admin
  begin
    insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash) values
      ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'daily_log', '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'RR', 'admin', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('a', 64));
    raise exception 'FAIL 2d: a wrong role was recorded';
  exception when insufficient_privilege then null;
  end;
  -- someone else's signature
  begin
    insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash) values
      ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'daily_log', '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'RR', 'reviewer', '00000000-0000-0000-0000-0000000005a2', -300, '{}', repeat('a', 64));
    raise exception 'FAIL 2e: signed with someone else''s signature';
  exception when insufficient_privilege then null;
  end;
end $$;
insert into public.report_signoffs (id, firm_id, job_id, visit_id, kind, signed_by, signer_name, signer_initials, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash, signed_at) values
  ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
   'daily_log', '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'RR', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{"log":{}}', repeat('a', 64), '2000-01-01');
do $$
begin
  if (select signed_at from public.report_signoffs where id = '00000000-0000-0000-0000-0000000005f1') < now() - interval '1 minute' then
    raise exception 'FAIL 2f: the sent signed_at was kept';
  end if;
end $$;

-- 3. Who reads what.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.report_signoffs) <> 1 then raise exception 'FAIL 3a: the admin could not see the sign-off'; end if;
  if exists (select 1 from public.user_signatures) then raise exception 'FAIL 3b: the admin saw someone else''s signature'; end if;
  begin
    update public.report_signoffs set signer_name = 'Changed';
    raise exception 'FAIL 3c: a sign-off was edited';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.report_signoffs) <> 1 then raise exception 'FAIL 3d: the visit''s tech could not see the sign-off'; end if;
  if (select count(*) from public.user_signatures) <> 1 then raise exception 'FAIL 3e: the tech could not see their own signature only'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.report_signoffs) then raise exception 'FAIL 3f: another tech saw the sign-off'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.report_signoffs) then raise exception 'FAIL 3g: another firm saw the sign-off'; end if;
end $$;

reset role;
select 'report_signoffs: all checks passed' as result;

rollback;
