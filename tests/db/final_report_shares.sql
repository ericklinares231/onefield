-- Sending a signed final report test (migration 20261214000029). Only the firm's
-- reviewers and admins record that a signed final report was sent, as themselves, for
-- a signed final report of their own firm; the time is the database's; add-only; only
-- the office sees them.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Reviewer R, Admin A, Tech T (on the job), Admin B (another firm).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'reviewer.r@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b0', 'admin.b@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'), ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b0', 'admin');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0');

-- A saved report (version 1) and its signed copy, as the server writes them.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select public.save_final_report('00000000-0000-0000-0000-0000000010b1', 0, 'letter', '{}', null, null, '{}');
reset role;
set local role service_role;
insert into public.user_signatures (id, user_id, method, typed_name, image_path, bytes) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000a1', 'typed', 'Reviewer R', '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-0000000005a1.png', 100);
insert into public.final_report_signoffs (id, firm_id, job_id, report_id, report_version, signed_by, signer_name, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash)
select '00000000-0000-0000-0000-0000000005f2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', r.id, 1,
       '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('c', 64)
from public.final_reports r where r.job_id = '00000000-0000-0000-0000-0000000010b1';
reset role;
set local role authenticated;

-- 1. A reviewer records sending; the time is the database's; add-only; not as someone else.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.final_report_shares (firm_id, signoff_id, shared_by, method, shared_at) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005f2', '00000000-0000-0000-0000-0000000000a1', 'share_sheet', '2000-01-01');
do $$
begin
  if (select shared_at from public.final_report_shares) < now() - interval '1 minute' then raise exception 'FAIL 1a: the sent shared_at was kept'; end if;
  begin
    insert into public.final_report_shares (firm_id, signoff_id, shared_by, method) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005f2', '00000000-0000-0000-0000-0000000000a0', 'email_app');
    raise exception 'FAIL 1b: recorded as someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.final_report_shares set method = 'email_app';
    raise exception 'FAIL 1c: a record was edited';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.final_report_shares;
    raise exception 'FAIL 1d: a record was deleted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. The job's tech can't record one or see them.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.final_report_shares) then raise exception 'FAIL 2a: a tech saw what was sent'; end if;
  begin
    insert into public.final_report_shares (firm_id, signoff_id, shared_by, method) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005f2', '00000000-0000-0000-0000-0000000000a2', 'share_sheet');
    raise exception 'FAIL 2b: a tech recorded a send';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 3. Another firm's admin sees nothing and can't record one (under either firm).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.final_report_shares) then raise exception 'FAIL 3a: another firm saw it'; end if;
  begin
    insert into public.final_report_shares (firm_id, signoff_id, shared_by, method) values
      ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000005f2', '00000000-0000-0000-0000-0000000000b0', 'share_sheet');
    raise exception 'FAIL 3b: recorded under another firm';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.final_report_shares (firm_id, signoff_id, shared_by, method) values
      ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000005f2', '00000000-0000-0000-0000-0000000000b0', 'share_sheet');
    raise exception 'FAIL 3c: recorded for a firm they aren''t in';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. The firm's admin sees it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.final_report_shares) <> 1 then raise exception 'FAIL 4a: the admin could not see the record'; end if;
end $$;

reset role;
select 'final_report_shares: all checks passed' as result;

rollback;
