-- A "Cancelled" job status (owner, 2026-12-26): a job with field work recorded can't be
-- deleted (field work is never deleted), so the office cancels it instead, with a
-- reason. Its visits and logs stay. A cancelled job takes no new visits. It can be put
-- back to Active ("Restore").

alter table public.jobs drop constraint jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('setup', 'active', 'complete', 'cancelled'));

alter table public.jobs
  add column cancel_reason text check (cancel_reason is null or length(trim(cancel_reason)) between 1 and 300),
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id),
  add constraint jobs_cancel_reason_when_cancelled check ((status = 'cancelled') = (cancel_reason is not null));

create index jobs_cancelled_by_idx on public.jobs (cancelled_by);

-- Who and when come from the database, never from the request.
create function private.stamp_job_cancelled()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
  elsif new.status <> 'cancelled' then
    new.cancelled_at := null;
    new.cancelled_by := null;
  else
    new.cancelled_at := old.cancelled_at;
    new.cancelled_by := old.cancelled_by;
  end if;
  return new;
end;
$$;
create trigger jobs_stamp_cancelled
  before update on public.jobs
  for each row execute function private.stamp_job_cancelled();

grant update (cancel_reason) on public.jobs to authenticated;

-- No field work on a cancelled job (as on a complete one).
create or replace function private.can_work_job(target_job uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_assigned(target_job)
    and exists (select 1 from public.jobs j where j.id = target_job and j.status not in ('complete', 'cancelled'));
$$;
