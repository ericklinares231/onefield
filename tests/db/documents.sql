-- Documents test: office uploads a document into its own firm's folder, creates
-- a job from it in one step, techs only see documents of jobs they are
-- assigned to, rows can't be confirmed without a work area, and firms stay
-- separate.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A   reviewer at Firm A
--   Tech One   tech at Firm A (assigned to the new job during the test)
--   Tech Two   tech at Firm A, not assigned
--   Admin B    admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

set local role authenticated;

-- 1. Office A uploads a file to Firm A's folder and records the document.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into storage.objects (bucket_id, name) values
  ('job-documents', '00000000-0000-0000-0000-00000000f00a/report-1.pdf');
insert into public.job_documents (id, firm_id, kind, file_name, storage_path, page_count, pages) values
  ('00000000-0000-0000-0000-0000000d0c01', '00000000-0000-0000-0000-00000000f00a', 'inspection_report',
   'report.pdf', '00000000-0000-0000-0000-00000000f00a/report-1.pdf', 1,
   '[{"page":1,"text":"Floor Mastic - Black: 2% chrysotile","method":"ocr"}]');

do $$
begin
  -- A file can't go into another firm's folder.
  begin
    insert into storage.objects (bucket_id, name) values
      ('job-documents', '00000000-0000-0000-0000-00000000f00b/sneaky.pdf');
    raise exception 'FAIL 1a: Office A uploaded into Firm B''s folder';
  exception when insufficient_privilege then
    null;
  end;
  -- Nor into a folder that isn't a firm at all.
  begin
    insert into storage.objects (bucket_id, name) values ('job-documents', 'loose/file.pdf');
    raise exception 'FAIL 1b: Office A uploaded outside any firm folder';
  exception when insufficient_privilege then
    null;
  end;
  -- A document row can't point at another firm's folder.
  begin
    insert into public.job_documents (firm_id, kind, file_name, storage_path, page_count, pages) values
      ('00000000-0000-0000-0000-00000000f00a', 'other', 'x.pdf',
       '00000000-0000-0000-0000-00000000f00b/x.pdf', 1, '[]');
    raise exception 'FAIL 1c: a document pointed into another firm''s folder';
  exception when check_violation then
    null;
  end;
end $$;

-- 2. Office A creates a job from the document: job, link and rows together.
select public.create_job_from_document(
  '00000000-0000-0000-0000-00000000f00a',
  '00000000-0000-0000-0000-0000000d0c01',
  '{"job_type":"asbestos_monitoring","client_name":"Client One","job_number":"","address":"100 Test Street, Springfield, VA 22150","state":"VA"}',
  '[{"work_area":"4th floor","material":"Floor Mastic - Black","asbestos_content":"2% chrysotile","category":"category_1","condition":"good","locations":"below carpet in Suite 210","quantity":820,"unit":"SF","source_page":1,"extracted_by":"code"},
    {"work_area":null,"material":"Fire Doors","asbestos_content":null,"category":"friable","condition":null,"locations":null,"quantity":null,"unit":null,"source_page":1,"extracted_by":"code"}]'
);

do $$
declare
  the_job uuid;
begin
  select job_id into the_job from public.job_documents where id = '00000000-0000-0000-0000-0000000d0c01';
  if the_job is null then
    raise exception 'FAIL 2a: the document was not attached to the new job';
  end if;
  if (select count(*) from public.job_materials where job_id = the_job and source = 'inspection_report'
        and document_id = '00000000-0000-0000-0000-0000000d0c01' and extracted_by = 'code') <> 2 then
    raise exception 'FAIL 2b: the two rows were not saved with their source';
  end if;
  -- The same document can't make a second job.
  begin
    perform public.create_job_from_document(
      '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000d0c01',
      '{"job_type":"asbestos_monitoring","client_name":"Again","address":"1 St","state":"VA"}', '[]');
    raise exception 'FAIL 2c: one document created two jobs';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  -- A row with no work area can't be confirmed.
  begin
    update public.job_materials
      set confirmed_by = '00000000-0000-0000-0000-0000000000a1', confirmed_at = now()
      where job_id = the_job and work_area is null;
    raise exception 'FAIL 2d: a row without a work area was confirmed';
  exception when check_violation then
    null;
  end;
  -- Once a work area is filled in, it can.
  update public.job_materials set work_area = 'Mechanical rooms' where job_id = the_job and work_area is null;
  update public.job_materials
    set confirmed_by = '00000000-0000-0000-0000-0000000000a1', confirmed_at = now()
    where job_id = the_job and material = 'Fire Doors';
  -- The document can't be moved to another job afterwards.
  update public.job_documents set job_id = null where id = '00000000-0000-0000-0000-0000000d0c01';
  if (select job_id from public.job_documents where id = '00000000-0000-0000-0000-0000000d0c01') is null then
    raise exception 'FAIL 2e: an attached document was detached';
  end if;

  -- A bad row stops the whole job from being created (all or nothing).
  insert into storage.objects (bucket_id, name) values
    ('job-documents', '00000000-0000-0000-0000-00000000f00a/report-2.pdf');
  insert into public.job_documents (id, firm_id, kind, file_name, storage_path, page_count, pages) values
    ('00000000-0000-0000-0000-0000000d0c02', '00000000-0000-0000-0000-00000000f00a', 'work_plan',
     'plan.pdf', '00000000-0000-0000-0000-00000000f00a/report-2.pdf', 1, '[]');
  begin
    perform public.create_job_from_document(
      '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000d0c02',
      '{"job_type":"asbestos_monitoring","client_name":"Client Two","address":"2 Test St","state":"MD"}',
      '[{"material":"Caulk","quantity":5,"unit":null}]');
    raise exception 'FAIL 2f: a job was created with a broken material row';
  exception when check_violation then
    null;
  end;
  if exists (select 1 from public.jobs where client_name = 'Client Two') then
    raise exception 'FAIL 2g: half a job was left behind';
  end if;

  -- Assign Tech One to the job for the next checks.
  insert into public.job_assignments (job_id, firm_id, user_id)
    values (the_job, '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2');
end $$;

-- 3. Tech One sees the job's document and its file, but not the unused draft.
--    Tech One can't add rows that claim to come from a document.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
declare
  the_job uuid;
begin
  if (select count(*) from public.job_documents) <> 1 then
    raise exception 'FAIL 3a: Tech One should see exactly the one attached document';
  end if;
  if (select count(*) from storage.objects where bucket_id = 'job-documents') <> 1 then
    raise exception 'FAIL 3b: Tech One should see exactly the one attached file';
  end if;
  select job_id into the_job from public.job_documents;
  begin
    insert into public.job_materials (job_id, firm_id, work_area, material, source, document_id) values
      (the_job, '00000000-0000-0000-0000-00000000f00a', 'Roof', 'Tar', 'tech_entered',
       '00000000-0000-0000-0000-0000000d0c01');
    raise exception 'FAIL 3c: a tech linked a row to a document';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values
      ('job-documents', '00000000-0000-0000-0000-00000000f00a/tech.pdf');
    raise exception 'FAIL 3d: a tech uploaded a job document';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 4. Tech Two (not assigned) sees no documents or files.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.job_documents) <> 0
     or (select count(*) from storage.objects where bucket_id = 'job-documents') <> 0 then
    raise exception 'FAIL 4: an unassigned tech can see documents';
  end if;
end $$;

-- 5. Admin B sees nothing of Firm A and can't use its draft document.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.job_documents) <> 0
     or (select count(*) from storage.objects where bucket_id = 'job-documents') <> 0 then
    raise exception 'FAIL 5a: Firm B can see Firm A documents';
  end if;
  begin
    perform public.create_job_from_document(
      '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000d0c02',
      '{"job_type":"asbestos_monitoring","client_name":"Steal","address":"3 St","state":"VA"}', '[]');
    raise exception 'FAIL 5b: Firm B used a Firm A document';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

-- 6. Signed-out visitors see nothing.
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.job_documents;
    raise exception 'FAIL 6: a signed-out visitor can read documents';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select 'PASS: all document checks passed' as result;

rollback;
