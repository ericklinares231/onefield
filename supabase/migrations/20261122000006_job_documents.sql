-- Job documents: an inspection report, work plan or other file uploaded when a
-- job is set up. The app reads each page (text layer or scanned text) so the
-- job form and material list can be filled in from it. The file itself lives
-- in a private storage bucket, in a folder named after the firm.
--
-- A document is uploaded before its job exists, so job_id starts empty and is
-- set once when the job is created from it.

create table public.job_documents (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  job_id uuid,
  kind text not null check (kind in ('inspection_report', 'work_plan', 'other')),
  file_name text not null check (length(trim(file_name)) > 0),
  storage_path text not null unique,
  page_count integer not null check (page_count > 0),
  -- One entry per page: {"page": 1, "text": "...", "method": "text" | "ocr"}
  pages jsonb not null check (jsonb_typeof(pages) = 'array'),
  uploaded_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (id, firm_id),
  -- The file must sit in the firm's own folder.
  check (split_part(storage_path, '/', 1) = firm_id::text),
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete cascade
);

create index job_documents_firm_id_idx on public.job_documents (firm_id);
create index job_documents_job_firm_idx on public.job_documents (job_id, firm_id);
create index job_documents_uploaded_by_idx on public.job_documents (uploaded_by);

alter table public.job_documents enable row level security;
revoke all on public.job_documents from anon;

create policy "office sees firm documents, techs see their jobs' documents"
  on public.job_documents for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (job_id is not null and (select private.is_assigned(job_id)))
  );

create policy "office adds documents"
  on public.job_documents for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and uploaded_by = (select auth.uid())
    and job_id is null
  );

-- The only change allowed: attaching a not-yet-attached document to a job.
create policy "office attaches documents to jobs"
  on public.job_documents for update to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])) and job_id is null)
  with check ((select private.has_role(firm_id, array['admin', 'reviewer'])));

revoke update on public.job_documents from authenticated;
grant update (job_id) on public.job_documents to authenticated;

-- MATERIAL ROWS: where each row came from.
-- work_area may be blank on a row read from a document (the report doesn't
-- always say which work area it belongs to), but a row can't be confirmed
-- until someone fills it in.
alter table public.job_materials drop constraint job_materials_work_area_check;
alter table public.job_materials
  alter column work_area drop not null,
  add constraint job_materials_work_area_check
    check (work_area is null or length(trim(work_area)) > 0),
  add constraint job_materials_confirm_needs_work_area
    check (confirmed_at is null or work_area is not null),
  add column condition text check (condition is null or length(trim(condition)) > 0),
  add column document_id uuid,
  add column source_page integer check (source_page is null or source_page > 0),
  -- 'code' = read by the app's own text rules and not changed before saving.
  -- 'ai' is reserved for the AI check (step 2).
  add column extracted_by text check (extracted_by in ('code', 'ai')),
  add constraint job_materials_document_fk
    foreign key (document_id, firm_id) references public.job_documents (id, firm_id),
  add constraint job_materials_page_needs_document
    check (source_page is null or document_id is not null),
  add constraint job_materials_extracted_needs_document
    check (extracted_by is null or document_id is not null);

alter table public.job_materials drop constraint job_materials_source_check;
alter table public.job_materials add constraint job_materials_source_check
  check (source in ('inspection_report', 'work_plan', 'other_document', 'tech_entered'));

create index job_materials_document_idx on public.job_materials (document_id, firm_id);

-- Techs keep adding rows only as tech-entered, never linked to a document.
drop policy "office or assigned tech adds materials" on public.job_materials;
create policy "office or assigned tech adds materials"
  on public.job_materials for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and confirmed_by is null
    and (
      (select private.has_role(firm_id, array['admin', 'reviewer']))
      or (
        (select private.is_assigned(job_id))
        and source = 'tech_entered'
        and document_id is null
        and extracted_by is null
      )
    )
  );

-- Office can also record a row's condition.
grant update (condition) on public.job_materials to authenticated;

-- CREATE A JOB FROM A DOCUMENT, all or nothing: the job, the link to the
-- document and the material rows are saved together, or none of them are.
-- Runs with the caller's own permissions, so every rule above still applies.
create function public.create_job_from_document(
  p_firm uuid,
  p_document uuid,
  p_job jsonb,
  p_materials jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_job uuid;
  doc_kind text;
  row_source text;
  linked integer;
begin
  select kind into doc_kind
  from public.job_documents
  where id = p_document and firm_id = p_firm and job_id is null;
  if doc_kind is null then
    raise exception 'Document not found or already used for a job';
  end if;

  row_source := case doc_kind
    when 'inspection_report' then 'inspection_report'
    when 'work_plan' then 'work_plan'
    else 'other_document'
  end;

  insert into public.jobs (firm_id, job_type, client_name, job_number, address, state)
  values (
    p_firm,
    p_job ->> 'job_type',
    p_job ->> 'client_name',
    nullif(p_job ->> 'job_number', ''),
    p_job ->> 'address',
    p_job ->> 'state'
  )
  returning id into new_job;

  update public.job_documents set job_id = new_job
  where id = p_document and firm_id = p_firm and job_id is null;
  get diagnostics linked = row_count;
  if linked <> 1 then
    raise exception 'Could not attach the document to the job';
  end if;

  insert into public.job_materials (
    job_id, firm_id, work_area, material, asbestos_content, category, condition,
    locations, quantity, unit, source, document_id, source_page, extracted_by
  )
  select
    new_job, p_firm, m.work_area, m.material, m.asbestos_content, m.category, m.condition,
    m.locations, m.quantity, m.unit, row_source, p_document, m.source_page, m.extracted_by
  from jsonb_to_recordset(p_materials) as m(
    work_area text, material text, asbestos_content text, category text, condition text,
    locations text, quantity numeric, unit text, source_page integer, extracted_by text
  );

  return new_job;
end;
$$;

revoke execute on function public.create_job_from_document(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.create_job_from_document(uuid, uuid, jsonb, jsonb) to authenticated;

-- FILE STORAGE: a private bucket. Files go in "<firm id>/<random id>.pdf".

-- Helper: is the signed-in person an admin or reviewer of the firm whose
-- folder this file is in? (Compares as text, so an odd folder name is simply
-- "no", never an error.)
create function private.is_office_for_path(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.firm_id::text = split_part(object_name, '/', 1)
      and m.user_id = (select auth.uid())
      and m.active
      and m.role in ('admin', 'reviewer')
  );
$$;

revoke execute on function private.is_office_for_path(text) from public, anon;
grant execute on function private.is_office_for_path(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-documents', 'job-documents', false, 52428800, array['application/pdf']);

create policy "office uploads documents to its firm folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-documents'
    and private.is_office_for_path(name)
  );

create policy "office and assigned techs read documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'job-documents'
    and (
      private.is_office_for_path(name)
      or exists (
        select 1 from public.job_documents d
        where d.storage_path = storage.objects.name
          and d.job_id is not null
          and (select private.is_assigned(d.job_id))
      )
    )
  );
