-- Air samples, step 3: sampling minimums (owner, 2026-11-29).
--
-- sample_minimums: each firm's minimums, as versions. A change is a new row
--   (who, when); a visit is checked against the newest version saved at or
--   before its check-in, so a past day never changes on its own. Every firm
--   starts with the pilot firm's IH's defaults (2026-11-28).
-- work_area_activities: what work happened in a work area on a visit (prep
--   work, abatement, final clearance; one or more), tapped by the tech. A
--   change is a new row; the newest is used.
-- minimum_changes: the IH changes one minimum for a work area on site, "today"
--   (this visit) or "job" (this visit and every later one on the job), always
--   with a reason. The newest change wins. The reviewer sees every one.
-- The app flags shortfalls; nothing is blocked.

-- FIRM MINIMUMS -----------------------------------------------------------------
create table public.sample_minimums (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  prep_background integer not null check (prep_background between 0 and 20),
  abatement_area integer not null check (abatement_area between 0 and 20),
  clearance_under_1500 integer not null check (clearance_under_1500 between 1 and 20),
  clearance_under_5000 integer not null check (clearance_under_5000 between 1 and 20),
  clearance_5000_up integer not null check (clearance_5000_up between 1 and 20),
  excursion_per_personal integer not null check (excursion_per_personal between 0 and 5),
  saved_at timestamptz not null default now(),
  -- Null only for the starting defaults.
  saved_by uuid references public.profiles (id)
);

create index sample_minimums_firm_idx on public.sample_minimums (firm_id, saved_at);
create index sample_minimums_saved_by_idx on public.sample_minimums (saved_by);

alter table public.sample_minimums enable row level security;
revoke all on public.sample_minimums from anon;

create policy "members see their firm's minimums"
  on public.sample_minimums for select to authenticated
  using ((select private.is_member(firm_id)));

create policy "admins add a version of the minimums"
  on public.sample_minimums for insert to authenticated
  with check (
    saved_by = (select auth.uid())
    and (select private.has_role(firm_id, array['admin']))
  );

revoke update, delete on public.sample_minimums from authenticated;

-- An admin's version is stamped with the server's time.
create function private.stamp_minimums_saved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.saved_by is not null then
    new.saved_at := now();
  end if;
  return new;
end;
$$;

create trigger sample_minimums_stamp_saved_at
  before insert on public.sample_minimums
  for each row execute function private.stamp_minimums_saved_at();

-- The pilot firm's IH's defaults, in effect from when the firm started.
create function private.seed_sample_minimums(target_firm uuid, effective timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.sample_minimums
    (firm_id, prep_background, abatement_area, clearance_under_1500, clearance_under_5000, clearance_5000_up, excursion_per_personal, saved_at)
  values (target_firm, 2, 2, 2, 3, 4, 1, effective);
$$;
revoke execute on function private.seed_sample_minimums(uuid, timestamptz) from public, anon, authenticated;

create function private.seed_new_firm_minimums()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_sample_minimums(new.id, new.created_at);
  return new;
end;
$$;
revoke execute on function private.seed_new_firm_minimums() from public, anon, authenticated;

create trigger firms_seed_sample_minimums
  after insert on public.firms
  for each row execute function private.seed_new_firm_minimums();

select private.seed_sample_minimums(id, created_at) from public.firms;

-- TODAY'S WORK PER WORK AREA ----------------------------------------------------
create table public.work_area_activities (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  work_area text not null check (length(trim(work_area)) between 1 and 200),
  prep boolean not null,
  abatement boolean not null,
  clearance boolean not null,
  saved_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  check (prep or abatement or clearance),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict
);

create index work_area_activities_visit_idx on public.work_area_activities (visit_id, saved_at);
create index work_area_activities_job_idx on public.work_area_activities (job_id, saved_at);
create index work_area_activities_firm_idx on public.work_area_activities (firm_id);
create index work_area_activities_created_by_idx on public.work_area_activities (created_by);

alter table public.work_area_activities enable row level security;
revoke all on public.work_area_activities from anon;

-- Assigned techs read the job's answers, so the next day starts from the last one.
create policy "office and assigned techs see today's work"
  on public.work_area_activities for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or created_by = (select auth.uid())
  );

create policy "tech records today's work on their own open visit"
  on public.work_area_activities for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_member(firm_id))
    and (select private.is_my_open_visit(visit_id))
  );

revoke update, delete on public.work_area_activities from authenticated;

create trigger work_area_activities_stamp_saved_at
  before insert on public.work_area_activities
  for each row execute function private.stamp_saved_at();

-- THE IH'S CHANGES ON SITE ------------------------------------------------------
create table public.minimum_changes (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  work_area text not null check (length(trim(work_area)) between 1 and 200),
  rule text not null check (rule in ('prep_background', 'abatement_area', 'clearance')),
  minimum integer not null check (minimum between 0 and 20),
  -- 'today': this visit only; 'job': this visit and every later one on the job.
  applies_to text not null check (applies_to in ('today', 'job')),
  reason text not null check (length(trim(reason)) between 1 and 500),
  saved_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict
);

create index minimum_changes_job_idx on public.minimum_changes (job_id, saved_at);
create index minimum_changes_visit_idx on public.minimum_changes (visit_id);
create index minimum_changes_firm_idx on public.minimum_changes (firm_id);
create index minimum_changes_created_by_idx on public.minimum_changes (created_by);

alter table public.minimum_changes enable row level security;
revoke all on public.minimum_changes from anon;

create policy "office and assigned techs see minimum changes"
  on public.minimum_changes for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or created_by = (select auth.uid())
  );

create policy "tech changes a minimum on their own open visit"
  on public.minimum_changes for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_member(firm_id))
    and (select private.is_my_open_visit(visit_id))
  );

revoke update, delete on public.minimum_changes from authenticated;

create trigger minimum_changes_stamp_saved_at
  before insert on public.minimum_changes
  for each row execute function private.stamp_saved_at();
