-- Final report saves from the server only (whole-codebase security review,
-- 2026-12-14): save_final_report was callable by any signed-in office member or
-- assigned tech through the REST API, skipping the server's checks on what is saved
-- (letter shape and sizes; which sentences may carry record ids). A sentence typed by
-- hand could then be tagged with a real record id and look drafted from the records.
-- Now only the server (secret key) calls it, after its checks, saying who the person
-- is; the function still checks that person's access, exactly as before.

drop function public.save_final_report(uuid, integer, text, jsonb, jsonb, text, uuid[]);

create function public.save_final_report(
  p_user uuid, p_job uuid, p_expected integer, p_kind text, p_letter jsonb, p_sections jsonb, p_request text, p_based_on uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_firm uuid;
  v_report uuid;
  v_version integer;
begin
  select j.firm_id into v_firm from public.jobs j where j.id = p_job;
  -- The person is an active admin or reviewer of the firm, or an active member assigned to the job.
  if v_firm is null or not exists (
    select 1 from public.memberships m
    where m.firm_id = v_firm and m.user_id = p_user and m.active
      and (m.role in ('admin', 'reviewer')
           or exists (select 1 from public.job_assignments a where a.job_id = p_job and a.user_id = p_user))
  ) then
    raise exception 'Only the office and the job''s techs edit its report' using errcode = '42501';
  end if;
  if p_kind not in ('draft', 'edit', 'change', 'letter') then
    raise exception 'Unknown kind of save' using errcode = '22023';
  end if;
  if p_kind = 'change' and nullif(trim(coalesce(p_request, '')), '') is null then
    raise exception 'A change saves what was asked' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_based_on, '{}')) b(id)
             where not exists (select 1 from public.report_signoffs s where s.id = b.id and s.job_id = p_job and s.firm_id = v_firm)) then
    raise exception 'A daily log sign-off isn''t from this job' using errcode = '22023';
  end if;

  select r.id, r.version into v_report, v_version from public.final_reports r where r.job_id = p_job for update;
  if coalesce(v_version, 0) <> p_expected then
    raise exception 'Someone else saved this report in the meantime. Reload to see their changes.' using errcode = '40001';
  end if;
  v_version := p_expected + 1;
  if v_report is null then
    insert into public.final_reports (firm_id, job_id, letter, sections, based_on, version, updated_by)
    values (v_firm, p_job, p_letter, p_sections, coalesce(p_based_on, '{}'), v_version, p_user)
    returning id into v_report;
  else
    update public.final_reports
       set letter = p_letter, sections = p_sections, based_on = coalesce(p_based_on, '{}'),
           version = v_version, updated_by = p_user, updated_at = now()
     where id = v_report;
  end if;
  insert into public.final_report_versions (firm_id, report_id, version, kind, request, letter, sections, based_on, saved_by)
  values (v_firm, v_report, v_version, p_kind, nullif(trim(coalesce(p_request, '')), ''), p_letter, p_sections, coalesce(p_based_on, '{}'), p_user);
  return v_version;
end;
$$;
revoke execute on function public.save_final_report(uuid, uuid, integer, text, jsonb, jsonb, text, uuid[]) from public, anon, authenticated;
grant execute on function public.save_final_report(uuid, uuid, integer, text, jsonb, jsonb, text, uuid[]) to service_role;

-- Also (the same security review): checking out needs an active membership too, so
-- a removed tech can't change a visit left open in any way (migration 30 covered
-- reading and adding; this covers the check-out update).
drop policy "tech checks out" on public.visits;
create policy "tech checks out"
  on public.visits for update to authenticated
  using (user_id = (select auth.uid()) and checked_out_at is null and (select private.is_member(firm_id)))
  with check (user_id = (select auth.uid()));
