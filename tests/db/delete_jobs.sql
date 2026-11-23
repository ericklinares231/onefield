-- Delete-job test: only a firm's admin can delete its jobs; the job's
-- assignments, material rows and documents go with it; nobody else (reviewer,
-- tech, another firm) can delete; only admins pass the "remove document file"
-- rule. (Supabase blocks deleting files with SQL, so the file rule is checked
-- through its helper; the app removes files through the Storage API.)
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Admin A    admin of Firm A
--   Office A   reviewer at Firm A
--   Tech One   tech at Firm A, assigned to the job
--   Admin B    admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

set local role authenticated;

-- Office A creates a job from a document (job, document, two rows) and assigns Tech One.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into storage.objects (bucket_id, name) values
  ('job-documents', '00000000-0000-0000-0000-00000000f00a/report-1.pdf');
insert into public.job_documents (id, firm_id, kind, file_name, storage_path, page_count, pages) values
  ('00000000-0000-0000-0000-0000000d0c01', '00000000-0000-0000-0000-00000000f00a', 'inspection_report',
   'report.pdf', '00000000-0000-0000-0000-00000000f00a/report-1.pdf', 1, '[]');
select public.create_job_from_document(
  '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000d0c01',
  '{"job_type":"asbestos_monitoring","client_name":"Client One","address":"1 Test St","state":"VA"}',
  '[{"work_area":"4th floor","material":"Caulk","quantity":10,"unit":"LF","source_page":1,"extracted_by":"code"},
    {"work_area":null,"material":"Gaskets","source_page":1,"extracted_by":"code"}]');
insert into public.job_assignments (job_id, firm_id, user_id)
  select job_id, firm_id, '00000000-0000-0000-0000-0000000000a2' from public.job_documents;

do $$
begin
  -- A reviewer can't delete the job (nothing happens).
  delete from public.jobs;
  if (select count(*) from public.jobs) <> 1 then
    raise exception 'FAIL 1a: a reviewer deleted a job';
  end if;
  -- A reviewer doesn't pass the file-removal rule.
  if private.is_admin_for_path('00000000-0000-0000-0000-00000000f00a/report-1.pdf') then
    raise exception 'FAIL 1b: a reviewer may remove document files';
  end if;
end $$;

-- 2. Tech One can't delete it either.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
delete from public.jobs;

-- 3. Admin B (another firm) can't delete it or its file.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
delete from public.jobs;
do $$
begin
  if private.is_admin_for_path('00000000-0000-0000-0000-00000000f00a/report-1.pdf') then
    raise exception 'FAIL 3: another firm''s admin may remove Firm A files';
  end if;
end $$;

-- 4. Admin A deletes it: assignments, rows and document go too; Admin A may remove the file.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.jobs) <> 1 then
    raise exception 'FAIL 2/3: a tech or another firm deleted the job';
  end if;
  delete from public.jobs;
  if (select count(*) from public.jobs) <> 0 then
    raise exception 'FAIL 4a: the admin could not delete the job';
  end if;
  if (select count(*) from public.job_materials) <> 0
     or (select count(*) from public.job_documents) <> 0
     or (select count(*) from public.job_assignments) <> 0 then
    raise exception 'FAIL 4b: something attached to the job was left behind';
  end if;
  if not private.is_admin_for_path('00000000-0000-0000-0000-00000000f00a/report-1.pdf') then
    raise exception 'FAIL 4c: the admin may not remove the firm''s files';
  end if;
end $$;

reset role;
select 'PASS: all delete-job checks passed' as result;

rollback;
