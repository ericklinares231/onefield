-- Quick job: the office types one line, checks the draft, and creates the job
-- with its material rows (and, if picked, its tech) in one go.
--
-- Material rows made this way are labelled 'quick_job' (not "inspection
-- report": nobody read them from a report), keep the typed line as their
-- source detail, and stay unconfirmed until a reviewer confirms them, like
-- every other row.

alter table public.job_materials drop constraint job_materials_source_check;
alter table public.job_materials add constraint job_materials_source_check
  check (source in ('inspection_report', 'work_plan', 'other_document', 'tech_entered', 'quick_job'));

-- CREATE A QUICK JOB, all or nothing: the job, its material rows and the
-- assignment (if a tech was picked) are saved together, or none of them are.
-- Runs with the caller's own permissions, so the existing rules apply: only
-- the firm's admins and reviewers create jobs and assign, and only people in
-- the firm can be assigned.
create function public.create_quick_job(p_firm uuid, p_job jsonb, p_materials jsonb, p_assign uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_job uuid;
begin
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

  insert into public.job_materials (
    job_id, firm_id, work_area, material, locations, quantity, unit, source, source_detail
  )
  select new_job, p_firm, m.work_area, m.material, m.locations, m.quantity, m.unit, 'quick_job', m.source_detail
  from jsonb_to_recordset(p_materials) as m(
    work_area text, material text, locations text, quantity numeric, unit text, source_detail text
  );

  if p_assign is not null then
    insert into public.job_assignments (job_id, firm_id, user_id) values (new_job, p_firm, p_assign);
  end if;

  return new_job;
end;
$$;

revoke execute on function public.create_quick_job(uuid, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.create_quick_job(uuid, jsonb, jsonb, uuid) to authenticated;
