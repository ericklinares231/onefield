-- Cap on new workers (owner, 2026-11-29; closes a /security-review finding from
-- air samples step 4).
--
-- Adding a worker finds an existing one when the name and last 4 match, so a
-- tech could confirm a guessed last 4 by trying 0000, 0001, ... and seeing
-- whether a new worker is made. Each wrong guess makes a new worker, so a tech
-- may add at most 10 new workers on one job in any 24 hours. Picking a worker
-- already on the job, or typing one again (found by the match), never counts
-- and is never blocked. Each tech has their own count. Fixed for every firm
-- (owner's choice), not a firm setting.

create function private.cap_new_job_workers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Runs after job_workers_number (triggers run in name order), which holds
  -- the job's lock, so two adds at the same moment are counted one at a time.
  if (
    select count(*) from public.job_workers w
    where w.job_id = new.job_id
      and w.created_by = new.created_by
      and w.created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'New worker limit reached on this job' using errcode = 'OF001';
  end if;
  return new;
end;
$$;
revoke execute on function private.cap_new_job_workers() from public, anon, authenticated;

create trigger job_workers_z_cap
  before insert on public.job_workers
  for each row execute function private.cap_new_job_workers();
