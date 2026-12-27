-- Cancelled jobs, tightened (from the branch code review, 2026-12-27): reviewers may edit
-- jobs, so they could have cancelled or restored a job through the API, bypassing the
-- app's admin-only buttons. The database now allows only a firm's admins to move a job
-- into or out of "cancelled", and a cancellation's reason can't be rewritten (restore,
-- then cancel again). From the security check: a complete job can't be cancelled (it
-- would leave the worker-data deletion schedule), nor a job someone is checked in on
-- (their field work would carry on); and worker identities on cancelled jobs are
-- deleted on the firm's schedule too, counted from when the job was cancelled.

create or replace function private.stamp_job_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.status = 'cancelled') is distinct from (old.status = 'cancelled')
     and auth.uid() is not null
     and not private.has_role(new.firm_id, array['admin']) then
    raise exception 'Only an admin can cancel or restore a job' using errcode = 'insufficient_privilege';
  end if;
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    if old.status = 'complete' then
      raise exception 'A complete job can''t be cancelled' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.visits v where v.job_id = new.id and v.checked_out_at is null) then
      raise exception 'Someone is checked in on this job: cancel it after they check out' using errcode = 'check_violation';
    end if;
  end if;
  if new.status = 'cancelled' and old.status = 'cancelled' and new.cancel_reason is distinct from old.cancel_reason then
    raise exception 'A cancellation''s reason can''t be changed: restore the job, then cancel it again' using errcode = 'check_violation';
  end if;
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
revoke execute on function private.stamp_job_cancelled() from public, anon, authenticated;

-- Worker identities: deleted on the firm's schedule for cancelled jobs too.
create or replace function private.delete_due_worker_identities()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  with rules as (
    select distinct on (r.firm_id) r.firm_id, r.delete_after_months
    from public.worker_data_rules r
    order by r.firm_id, r.saved_at desc, r.id
  ),
  due as (
    select w.id
    from public.job_workers w
    join public.jobs j on j.id = w.job_id
    join rules on rules.firm_id = w.firm_id
    where rules.delete_after_months is not null
      and (
        (j.status = 'complete' and j.completed_at is not null
          and j.completed_at < now() - make_interval(months => rules.delete_after_months))
        or (j.status = 'cancelled' and j.cancelled_at is not null
          and j.cancelled_at < now() - make_interval(months => rules.delete_after_months))
      )
      and w.identity_deleted_at is null
  ),
  gone as (
    delete from public.job_worker_identities i using due where i.worker_id = due.id returning i.worker_id
  )
  update public.job_workers w set identity_deleted_at = now() from due where w.id = due.id;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function private.delete_due_worker_identities() from public, anon, authenticated;
