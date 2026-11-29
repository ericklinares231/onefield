-- Notifications and permits can be marked "not needed" for a job, with a
-- reason (owner, 2026-11-28: e.g. a residential job). Null = needed (every
-- existing job stays as it is). The office (admins, reviewers) sets it, under
-- the existing "office updates jobs" rule. Who changed it and when is filled
-- in by the database itself, so the reviewer can see it and it can't be faked.
alter table public.jobs
  add column notices_not_needed text
    check (notices_not_needed is null or length(trim(notices_not_needed)) between 1 and 200),
  add column notices_decided_by uuid references public.profiles (id),
  add column notices_decided_at timestamptz;

comment on column public.jobs.notices_not_needed is
  'Why this job needs no notifications or permits (e.g. Residential); null = needed.';
comment on column public.jobs.notices_decided_by is
  'Who last changed notices_not_needed (set by trigger).';

create index jobs_notices_decided_by_idx on public.jobs (notices_decided_by);

-- Stamp who and when whenever the choice changes.
create function private.stamp_notices_decision() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.notices_not_needed is distinct from old.notices_not_needed then
    new.notices_decided_by := (select auth.uid());
    new.notices_decided_at := now();
  else
    new.notices_decided_by := old.notices_decided_by;
    new.notices_decided_at := old.notices_decided_at;
  end if;
  return new;
end;
$$;

create trigger jobs_stamp_notices_decision
  before update on public.jobs
  for each row execute function private.stamp_notices_decision();

-- Column-level update rights (see 20261122000005): only the reason itself;
-- who/when are set by the trigger above.
grant update (notices_not_needed) on public.jobs to authenticated;
