-- A tech removed from the firm loses access to everything, also their own past
-- records (safety gate, owner 2026-12-14). Found by the removed-tech check: the
-- "techs see their own" rules and the "my visit" / "my open visit" / "my open
-- inspection" helpers asked only who created a row, not whether that person is still
-- an active member of the firm. So a removed tech could still read their own visits,
-- notes, samples, photos and signed daily logs, and add to a visit left open. The app
-- itself already refused them (every page and save checks membership first); now the
-- database does too. Office access and everything else is unchanged.

-- The helpers: the visit's firm must still count the person as an active member.
create or replace function private.is_my_open_visit(target_visit uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.visits v
    join public.memberships m on m.firm_id = v.firm_id and m.user_id = v.user_id and m.active
    where v.id = target_visit and v.user_id = (select auth.uid()) and v.checked_out_at is null
  );
$$;

create or replace function private.is_my_visit(target_visit uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.visits v
    join public.memberships m on m.firm_id = v.firm_id and m.user_id = v.user_id and m.active
    where v.id = target_visit and v.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_my_open_inspection(target_inspection uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pre_work_inspections i
    join public.visits v on v.id = i.visit_id
    join public.memberships m on m.firm_id = v.firm_id and m.user_id = v.user_id and m.active
    where i.id = target_inspection
      and i.created_by = (select auth.uid())
      and v.user_id = (select auth.uid())
      and v.checked_out_at is null
  );
$$;

-- "Techs see their own": only while they are an active member of the row's firm.

drop policy "office sees firm samples, techs their own" on public.air_samples;
create policy "office sees firm samples, techs their own"
  on public.air_samples for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm clearance areas, techs their own" on public.clearance_areas;
create policy "office sees firm clearance areas, techs their own"
  on public.clearance_areas for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm inspection items, techs their own" on public.pre_work_inspection_items;
create policy "office sees firm inspection items, techs their own"
  on public.pre_work_inspection_items for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm inspections, techs their own" on public.pre_work_inspections;
create policy "office sees firm inspections, techs their own"
  on public.pre_work_inspections for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm visit details, techs their own" on public.visit_details;
create policy "office sees firm visit details, techs their own"
  on public.visit_details for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm log, techs see their own visits' log" on public.visit_log;
create policy "office sees firm log, techs see their own visits' log"
  on public.visit_log for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm photos, techs their own" on public.visit_photos;
create policy "office sees firm photos, techs their own"
  on public.visit_photos for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm re-checks, techs their own" on public.work_rechecks;
create policy "office sees firm re-checks, techs their own"
  on public.work_rechecks for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office sees firm visits, techs see their own" on public.visits;
create policy "office sees firm visits, techs see their own"
  on public.visits for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (user_id = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and the assigned tech see assignments" on public.job_assignments;
create policy "office and the assigned tech see assignments"
  on public.job_assignments for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (user_id = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and assigned techs see minimum changes" on public.minimum_changes;
create policy "office and assigned techs see minimum changes"
  on public.minimum_changes for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and assigned techs see scope changes" on public.scope_changes;
create policy "office and assigned techs see scope changes"
  on public.scope_changes for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and assigned techs see briefings" on public.visit_briefings;
create policy "office and assigned techs see briefings"
  on public.visit_briefings for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and assigned techs see scope items" on public.visit_scope_items;
create policy "office and assigned techs see scope items"
  on public.visit_scope_items for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and assigned techs see scopes" on public.visit_scopes;
create policy "office and assigned techs see scopes"
  on public.visit_scopes for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and assigned techs see today's work" on public.work_area_activities;
create policy "office and assigned techs see today's work"
  on public.work_area_activities for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or (created_by = (select auth.uid()) and (select private.is_member(firm_id)))
  );

drop policy "office and the visit's tech see sign-offs" on public.report_signoffs;
create policy "office and the visit's tech see sign-offs"
  on public.report_signoffs for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (
      (select private.is_member(firm_id))
      and exists (select 1 from public.visits v where v.id = visit_id and v.user_id = (select auth.uid()))
    )
  );
