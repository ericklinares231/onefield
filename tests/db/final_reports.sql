-- Final reports test (migration 20261213000025). The office and the job's
-- assigned techs see and save the report; every save is a new version (add-only);
-- a save from a stale version is refused; another firm and an unassigned tech
-- can't see or save; only admins change the firm's wording; Claude requests are
-- limited per hour; only a reviewer or admin signs, the current version, with
-- their own signature.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Reviewer R, Admin A, Tech T (assigned), Tech U (not assigned), Admin B (another firm).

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


-- 1. The assigned tech drafts (version 1) and edits (version 2); a stale save is refused.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if public.save_final_report('00000000-0000-0000-0000-0000000010b1', 0, 'draft', null, '{"observations":[]}', null, array['00000000-0000-0000-0000-0000000005f1']::uuid[]) <> 1 then raise exception 'FAIL 1a'; end if;
  if public.save_final_report('00000000-0000-0000-0000-0000000010b1', 1, 'edit', null, '{"observations":[{"text":"x","sources":null}]}', null, array['00000000-0000-0000-0000-0000000005f1']::uuid[]) <> 2 then raise exception 'FAIL 1b'; end if;
  begin
    perform public.save_final_report('00000000-0000-0000-0000-0000000010b1', 1, 'edit', null, '{}', null, '{}');
    raise exception 'FAIL 1c: a stale save went through';
  exception when serialization_failure then null;
  end;
  begin
    perform public.save_final_report('00000000-0000-0000-0000-0000000010b1', 2, 'change', null, '{}', '  ', '{}');
    raise exception 'FAIL 1d: a change without the request';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_final_report('00000000-0000-0000-0000-0000000010b1', 2, 'edit', null, '{}', null, array['00000000-0000-0000-0000-000000000999']::uuid[]);
    raise exception 'FAIL 1e: based on a sign-off of another job';
  exception when invalid_parameter_value then null;
  end;
  if (select count(*) from public.final_report_versions) <> 2 then raise exception 'FAIL 1f: versions not kept'; end if;
  begin
    update public.final_report_versions set request = 'x';
    raise exception 'FAIL 1g: a version was edited';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.final_reports set version = 9;
    raise exception 'FAIL 1h: the report was written directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. A tech not on the job, and another firm's admin, can't see or save it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.final_reports) or exists (select 1 from public.final_report_versions) then raise exception 'FAIL 2a: unassigned tech saw it'; end if;
  begin
    perform public.save_final_report('00000000-0000-0000-0000-0000000010b1', 2, 'edit', null, '{}', null, '{}');
    raise exception 'FAIL 2b: unassigned tech saved';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.claim_ai_request('00000000-0000-0000-0000-0000000010b1', 'final_report_draft');
    raise exception 'FAIL 2c: unassigned tech asked Claude';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.final_reports) then raise exception 'FAIL 2d: another firm saw it'; end if;
  begin
    perform public.save_final_report('00000000-0000-0000-0000-0000000010b1', 2, 'edit', null, '{}', null, '{}');
    raise exception 'FAIL 2e: another firm saved';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 3. Wording: the admin writes it; the reviewer and techs read it, never write it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.firm_report_wording (firm_id, wording, updated_by) values ('00000000-0000-0000-0000-00000000f00a', '{"firmName":"Firm A (test)"}', '00000000-0000-0000-0000-0000000000a0');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if not exists (select 1 from public.firm_report_wording) then raise exception 'FAIL 3a: the tech can''t read the wording'; end if;
  update public.firm_report_wording set wording = '{}';
  if (select wording->>'firmName' from public.firm_report_wording) is null then raise exception 'FAIL 3b: a tech changed the wording'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  update public.firm_report_wording set wording = '{}';
  if (select wording->>'firmName' from public.firm_report_wording) is null then raise exception 'FAIL 3c: a reviewer changed the wording'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.firm_report_wording) then raise exception 'FAIL 3d: another firm read the wording'; end if;
end $$;

-- 4. Claude requests: 20 an hour per person, then no.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  for i in 1..20 loop
    if not public.claim_ai_request('00000000-0000-0000-0000-0000000010b1', 'final_report_change') then raise exception 'FAIL 4a: refused under the limit (%)', i; end if;
  end loop;
  if public.claim_ai_request('00000000-0000-0000-0000-0000000010b1', 'final_report_change') then raise exception 'FAIL 4b: the 21st request went through'; end if;
  if exists (select 1 from public.ai_requests) then raise exception 'FAIL 4c: a tech can read the requests'; end if;
end $$;

-- 5. Signing (from the server): a reviewer, the current version, their own signature; a tech or an old version, no.
reset role;
set local role service_role;
do $$
declare r uuid := (select id from public.final_reports);
begin
  insert into public.final_report_signoffs (id, firm_id, job_id, report_id, report_version, signed_by, signer_name, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash, signed_at)
  values (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', r, 2, '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('b', 64), '2000-01-01');
  if (select signed_at from public.final_report_signoffs) < now() - interval '1 minute' then raise exception 'FAIL 5a: the sent signed_at was kept'; end if;
  begin
    insert into public.final_report_signoffs (id, firm_id, job_id, report_id, report_version, signed_by, signer_name, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', r, 1, '00000000-0000-0000-0000-0000000000a1', 'Reviewer R', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('b', 64));
    raise exception 'FAIL 5b: an old version was signed';
  exception when serialization_failure then null;
  end;
  begin
    insert into public.final_report_signoffs (id, firm_id, job_id, report_id, report_version, signed_by, signer_name, signer_role, signature_id, signer_utc_offset_minutes, content, content_hash)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', r, 2, '00000000-0000-0000-0000-0000000000a2', 'Tech T', 'reviewer', '00000000-0000-0000-0000-0000000005a1', -300, '{}', repeat('b', 64));
    raise exception 'FAIL 5c: a tech signed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.final_report_signoffs) <> 1 then raise exception 'FAIL 5d: the job''s tech can''t see the signed copy'; end if;
end $$;

reset role;
select 'final_reports: all checks passed' as result;

rollback;
