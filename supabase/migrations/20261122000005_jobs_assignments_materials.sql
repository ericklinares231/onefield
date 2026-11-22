-- Jobs, who is assigned to them, and each job's material list.
--
-- Admins and reviewers ("office") see and manage all of their firm's jobs.
-- Techs only see the jobs they are assigned to. Every row carries firm_id,
-- and the links between tables can't cross from one firm to another.

-- JOBS: one row per job (a site the firm monitors or assesses).
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  job_type text not null check (job_type in ('asbestos_monitoring', 'mold_assessment')),
  client_name text not null check (length(trim(client_name)) > 0),
  job_number text check (job_number is null or length(trim(job_number)) > 0),
  address text not null check (length(trim(address)) > 0),
  state text not null check (state ~ '^[A-Z]{2}$'),
  status text not null default 'setup' check (status in ('setup', 'active', 'complete')),
  neshap_notice_date date,
  doli_notice_date date,
  permit_numbers text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (id, firm_id)
);

create index jobs_firm_id_idx on public.jobs (firm_id);
create index jobs_created_by_idx on public.jobs (created_by);

-- JOB ASSIGNMENTS: which techs work a job.
create table public.job_assignments (
  job_id uuid not null,
  firm_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  primary key (job_id, user_id),
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete cascade
);

create index job_assignments_user_id_idx on public.job_assignments (user_id);
create index job_assignments_assigned_by_idx on public.job_assignments (assigned_by);
create index job_assignments_job_firm_idx on public.job_assignments (job_id, firm_id);

-- JOB MATERIALS: the job's material list, read from the inspection report or
-- entered by the tech on site when no scope came with the job.
create table public.job_materials (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null,
  firm_id uuid not null,
  work_area text not null check (length(trim(work_area)) > 0),
  material text not null check (length(trim(material)) > 0),
  asbestos_content text,
  category text check (category in ('friable', 'category_1', 'category_2')),
  locations text,
  quantity numeric check (quantity is null or quantity > 0),
  unit text check (unit in ('SF', 'LF', 'each')),
  source text not null check (source in ('inspection_report', 'tech_entered')),
  source_detail text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  -- A quantity always has a unit, and a unit always has a quantity.
  check ((quantity is null) = (unit is null)),
  check ((confirmed_by is null) = (confirmed_at is null)),
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete cascade
);

create index job_materials_job_firm_idx on public.job_materials (job_id, firm_id);
create index job_materials_created_by_idx on public.job_materials (created_by);
create index job_materials_confirmed_by_idx on public.job_materials (confirmed_by);

-- Helper: is the signed-in person assigned to this job?
create function private.is_assigned(target_job uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.job_assignments a
    join public.memberships m on m.firm_id = a.firm_id and m.user_id = a.user_id
    where a.job_id = target_job
      and a.user_id = (select auth.uid())
      and m.active
  );
$$;

-- Helper: is this person an active member of this firm? (Used so a job can
-- only be assigned to someone who actually works for the firm.)
create function private.user_in_firm(target_firm uuid, target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.firm_id = target_firm and m.user_id = target_user and m.active
  );
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_assigned(uuid) to authenticated;
grant execute on function private.user_in_firm(uuid, uuid) to authenticated;

alter table public.jobs enable row level security;
alter table public.job_assignments enable row level security;
alter table public.job_materials enable row level security;
revoke all on public.jobs, public.job_assignments, public.job_materials from anon;

-- JOBS
create policy "office sees firm jobs, techs see assigned jobs"
  on public.jobs for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(id))
  );

create policy "office creates jobs"
  on public.jobs for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and created_by = (select auth.uid())
  );

create policy "office updates jobs"
  on public.jobs for update to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])))
  with check ((select private.has_role(firm_id, array['admin', 'reviewer'])));

-- Office can't change who created a job or move it to another firm.
revoke update on public.jobs from authenticated;
grant update (job_type, client_name, job_number, address, state, status,
              neshap_notice_date, doli_notice_date, permit_numbers)
  on public.jobs to authenticated;

-- JOB ASSIGNMENTS
create policy "office and the assigned tech see assignments"
  on public.job_assignments for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or user_id = (select auth.uid())
  );

create policy "office assigns firm members"
  on public.job_assignments for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and (select private.user_in_firm(firm_id, user_id))
    and assigned_by = (select auth.uid())
  );

create policy "office removes assignments"
  on public.job_assignments for delete to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])));

-- JOB MATERIALS
create policy "anyone who can see the job sees its materials"
  on public.job_materials for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
  );

-- Office adds rows from the report; an assigned tech adds rows from the site,
-- always marked as tech-entered and unconfirmed.
create policy "office or assigned tech adds materials"
  on public.job_materials for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and confirmed_by is null
    and (
      (select private.has_role(firm_id, array['admin', 'reviewer']))
      or ((select private.is_assigned(job_id)) and source = 'tech_entered')
    )
  );

-- Only office edits or confirms rows; confirmation is always in their own name.
create policy "office edits and confirms materials"
  on public.job_materials for update to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])))
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and (confirmed_by is null or confirmed_by = (select auth.uid()))
  );

revoke update on public.job_materials from authenticated;
grant update (work_area, material, asbestos_content, category, locations, quantity, unit,
              source_detail, confirmed_by, confirmed_at)
  on public.job_materials to authenticated;

create policy "office deletes unconfirmed materials"
  on public.job_materials for delete to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])) and confirmed_at is null);
