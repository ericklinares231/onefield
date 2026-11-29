-- Notifications and permits can be marked "not needed" for a job, with a
-- reason (owner, 2026-11-28: e.g. a residential job). Null = needed (every
-- existing job stays as it is). The office (admins, reviewers) sets it, under
-- the existing "office updates jobs" rule.
alter table public.jobs
  add column notices_not_needed text
    check (notices_not_needed is null or length(trim(notices_not_needed)) between 1 and 200);

comment on column public.jobs.notices_not_needed is
  'Why this job needs no notifications or permits (e.g. Residential); null = needed.';

-- Column-level update rights (see 20261122000005): add the new column.
grant update (notices_not_needed) on public.jobs to authenticated;
