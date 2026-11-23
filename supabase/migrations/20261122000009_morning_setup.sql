-- Morning setup: the supervisor briefing and the pre-work inspection
-- (checklist + manometer), one of each per work area per visit.
--
-- Briefing: on the first day for a work area every answer is given. On later
-- days the screen starts from the latest briefing for the same job and work
-- area (carried_from), and the tech confirms each line "same" or changes it.
-- What changed is worked out by comparing the two rows, so it can never fall
-- out of step with the answers.
--
-- Inspection: only the checklist items the tech tapped are stored, so report
-- bullets come only from those. The manometer is either a reading (in. w.c.,
-- stored as entered) or "no manometer on site". Pass/fail is calculated by
-- the app, never stored.
--
-- Like the visit log, nothing here can be edited or deleted, and only the
-- tech can write, and only into their own open visit.

create table public.visit_briefings (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  work_area text not null check (length(trim(work_area)) between 1 and 120),
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  supervisor_name text not null check (length(trim(supervisor_name)) between 1 and 120),
  containment text not null check (containment in ('full', 'mini', 'none')),
  decon text check (decon in ('three_stage', 'other')),
  decon_other text check (decon_other is null or length(trim(decon_other)) between 1 and 200),
  negative_air_count integer check (negative_air_count between 0 and 50),
  exhaust text check (exhaust in ('exterior', 'other')),
  exhaust_other text check (exhaust_other is null or length(trim(exhaust_other)) between 1 and 200),
  respirator text not null check (respirator in ('half_mask_hepa', 'full_face_hepa', 'papr')),
  full_body_suits boolean not null,
  personal_samples_requested boolean not null,
  -- The earlier briefing this one started from (same job), or null on day 1.
  carried_from uuid,
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (id, firm_id),
  unique (id, job_id),
  unique (id, visit_id),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  foreign key (carried_from, job_id) references public.visit_briefings (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0),
  -- With containment: decon and negative air are required (no defaults).
  -- Without: they are not asked, so they must be empty.
  check (
    (containment = 'none' and decon is null and decon_other is null and negative_air_count is null
      and exhaust is null and exhaust_other is null)
    or (containment <> 'none' and decon is not null and negative_air_count is not null)
  ),
  check ((coalesce(decon, '') = 'other') = (decon_other is not null)),
  -- Where the machines exhaust is asked only when there is at least one.
  check ((coalesce(negative_air_count, 0) > 0) = (exhaust is not null)),
  check ((coalesce(exhaust, '') = 'other') = (exhaust_other is not null))
);

-- One briefing per work area per visit (a visit can cover two floors).
create unique index visit_briefings_one_per_area on public.visit_briefings (visit_id, lower(trim(work_area)));
create index visit_briefings_job_area_idx on public.visit_briefings (job_id, lower(trim(work_area)), at desc);
create index visit_briefings_visit_firm_idx on public.visit_briefings (visit_id, firm_id);
create index visit_briefings_visit_job_idx on public.visit_briefings (visit_id, job_id);
create index visit_briefings_carried_idx on public.visit_briefings (carried_from, job_id);
create index visit_briefings_firm_idx on public.visit_briefings (firm_id);
create index visit_briefings_created_by_idx on public.visit_briefings (created_by);

create table public.pre_work_inspections (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  briefing_id uuid not null unique,
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  -- Inches of water column, as entered (e.g. -0.022). Pass/fail is calculated.
  manometer_reading numeric(5, 3) check (manometer_reading between -9.999 and 9.999),
  no_manometer boolean not null,
  work_authorized boolean not null,
  not_authorized_reason text check (not_authorized_reason is null or length(not_authorized_reason) <= 500),
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (id, firm_id),
  foreign key (briefing_id, firm_id) references public.visit_briefings (id, firm_id) on delete restrict,
  foreign key (briefing_id, visit_id) references public.visit_briefings (id, visit_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0),
  -- Exactly one: a reading, or "no manometer on site".
  check (no_manometer = (manometer_reading is null)),
  check (work_authorized or length(trim(coalesce(not_authorized_reason, ''))) > 0),
  check (not work_authorized or not_authorized_reason is null)
);

create index pre_work_inspections_briefing_firm_idx on public.pre_work_inspections (briefing_id, firm_id);
create index pre_work_inspections_briefing_visit_idx on public.pre_work_inspections (briefing_id, visit_id);
create index pre_work_inspections_visit_job_idx on public.pre_work_inspections (visit_id, job_id);
create index pre_work_inspections_firm_idx on public.pre_work_inspections (firm_id);
create index pre_work_inspections_created_by_idx on public.pre_work_inspections (created_by);

-- Only items the tech tapped. label_shown keeps the words on the phone that day.
create table public.pre_work_inspection_items (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  inspection_id uuid not null,
  item text not null check (item in (
    'containment_built', 'poly_and_barriers', 'decon_unit', 'negative_air', 'tools_staged',
    'removal_equipment', 'hepa_and_water', 'workers_ppe', 'waste_materials'
  )),
  result text not null check (result in ('ok', 'problem')),
  note text check (note is null or length(trim(note)) between 1 and 1000),
  label_shown text not null check (length(label_shown) between 1 and 200),
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (inspection_id, item),
  foreign key (inspection_id, firm_id) references public.pre_work_inspections (id, firm_id) on delete restrict,
  -- A problem always says what the problem is.
  check (result = 'ok' or note is not null)
);

create index pre_work_items_inspection_firm_idx on public.pre_work_inspection_items (inspection_id, firm_id);
create index pre_work_items_firm_idx on public.pre_work_inspection_items (firm_id);
create index pre_work_items_created_by_idx on public.pre_work_inspection_items (created_by);

-- Helper: is this inspection the signed-in person's, on a visit still open?
create function private.is_my_open_inspection(target_inspection uuid)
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
    where i.id = target_inspection
      and i.created_by = (select auth.uid())
      and v.user_id = (select auth.uid())
      and v.checked_out_at is null
  );
$$;

revoke execute on function private.is_my_open_inspection(uuid) from public, anon;
grant execute on function private.is_my_open_inspection(uuid) to authenticated;

-- The server's own save time (the existing helper sets saved_at).
create trigger visit_briefings_stamp before insert on public.visit_briefings
  for each row execute function private.stamp_saved_at();
create trigger pre_work_inspections_stamp before insert on public.pre_work_inspections
  for each row execute function private.stamp_saved_at();

alter table public.visit_briefings enable row level security;
alter table public.pre_work_inspections enable row level security;
alter table public.pre_work_inspection_items enable row level security;
revoke all on public.visit_briefings, public.pre_work_inspections, public.pre_work_inspection_items from anon;
revoke update, delete on public.visit_briefings, public.pre_work_inspections, public.pre_work_inspection_items
  from authenticated;

-- BRIEFINGS: office reads the firm's; techs assigned to the job read its
-- briefings (so tomorrow's tech can start from today's answers).
create policy "office and assigned techs see briefings"
  on public.visit_briefings for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or created_by = (select auth.uid())
  );

create policy "tech adds a briefing to their own open visit"
  on public.visit_briefings for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

-- INSPECTIONS AND ITEMS: office reads the firm's; techs read their own.
create policy "office sees firm inspections, techs their own"
  on public.pre_work_inspections for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech adds an inspection to their own open visit"
  on public.pre_work_inspections for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

create policy "office sees firm inspection items, techs their own"
  on public.pre_work_inspection_items for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech adds items to their own open inspection"
  on public.pre_work_inspection_items for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_inspection(inspection_id))
  );

-- SAVE AN INSPECTION, all or nothing: the inspection and its tapped items
-- together. Runs with the caller's own permissions, so every rule above
-- applies. Saving the same inspection id again (a retry) does nothing.
create function public.save_pre_work_inspection(p_inspection jsonb, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid := (p_inspection ->> 'id')::uuid;
  new_firm uuid := (p_inspection ->> 'firm_id')::uuid;
begin
  if exists (select 1 from public.pre_work_inspections where id = new_id) then
    return;
  end if;

  insert into public.pre_work_inspections (
    id, firm_id, job_id, visit_id, briefing_id, at, entered_later, later_reason,
    manometer_reading, no_manometer, work_authorized, not_authorized_reason
  ) values (
    new_id,
    new_firm,
    (p_inspection ->> 'job_id')::uuid,
    (p_inspection ->> 'visit_id')::uuid,
    (p_inspection ->> 'briefing_id')::uuid,
    (p_inspection ->> 'at')::timestamptz,
    (p_inspection ->> 'entered_later')::boolean,
    p_inspection ->> 'later_reason',
    (p_inspection ->> 'manometer_reading')::numeric,
    (p_inspection ->> 'no_manometer')::boolean,
    (p_inspection ->> 'work_authorized')::boolean,
    p_inspection ->> 'not_authorized_reason'
  );

  insert into public.pre_work_inspection_items (firm_id, inspection_id, item, result, note, label_shown)
  select new_firm, new_id, i.item, i.result, i.note, i.label_shown
  from jsonb_to_recordset(p_items) as i(item text, result text, note text, label_shown text);
end;
$$;

revoke execute on function public.save_pre_work_inspection(jsonb, jsonb) from public, anon;
grant execute on function public.save_pre_work_inspection(jsonb, jsonb) to authenticated;
