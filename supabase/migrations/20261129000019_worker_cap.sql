-- Cap on new workers (owner, 2026-11-29; closes a /security-review finding from
-- air samples step 4).
--
-- Adding a worker finds an existing one when the name and last 4 match, so a
-- tech could confirm a guessed last 4 by trying 0000, 0001, ... and seeing
-- whether a new worker is made. So a tech may add at most 10 new workers on
-- one job in any 24 hours, and once at the limit every typed worker is refused
-- the same way, whether or not it would match (otherwise the refusal itself
-- would answer the guess). Picking a worker from the job's list never counts
-- and is never blocked (it doesn't call add_job_worker). Each tech has their
-- own count. Fixed for every firm (owner's choice), not a firm setting; the
-- app's message uses the same number (NEW_WORKER_LIMIT in lib/checks/worker.ts).

-- True when the signed-in person has added the most new workers allowed on the
-- job in the last 24 hours. Callers hold the job's lock (below) so two adds at
-- the same moment are counted one at a time.
create function private.at_new_worker_limit(p_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 10 from public.job_workers w
  where w.job_id = p_job_id
    and w.created_by = (select auth.uid())
    and w.created_at > now() - interval '24 hours';
$$;
revoke execute on function private.at_new_worker_limit(uuid) from public, anon;
grant execute on function private.at_new_worker_limit(uuid) to authenticated;

-- The same lock the worker numbering takes (job_workers_number); taking it
-- twice in one transaction is fine.
create function private.lock_job_workers(p_job_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended(p_job_id::text, 2));
$$;
revoke execute on function private.lock_job_workers(uuid) from public, anon;
grant execute on function private.lock_job_workers(uuid) to authenticated;

-- Adding a typed worker: the limit is checked before the match, so at the
-- limit a right guess and a wrong one get the same answer.
create or replace function public.add_job_worker(
  p_worker_id uuid, p_visit_id uuid, p_initials text, p_match_hash text,
  p_name_enc text, p_last4_enc text, p_key_id text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  found uuid;
begin
  select id, firm_id, job_id into v from public.visits where id = p_visit_id;
  if v.id is null then
    raise exception 'Visit not found' using errcode = '42501';
  end if;
  perform private.lock_job_workers(v.job_id);
  if private.at_new_worker_limit(v.job_id) then
    raise exception 'New worker limit reached on this job' using errcode = 'OF001';
  end if;
  select w.id into found from public.job_workers w where w.job_id = v.job_id and w.match_hash = p_match_hash;
  if found is not null then
    return found;
  end if;
  insert into public.job_workers (id, firm_id, job_id, visit_id, number, initials, match_hash)
    values (p_worker_id, v.firm_id, v.job_id, v.id, 1, p_initials, p_match_hash);
  insert into public.job_worker_identities (worker_id, firm_id, name_enc, last4_enc, key_id)
    values (p_worker_id, v.firm_id, p_name_enc, p_last4_enc, p_key_id);
  return p_worker_id;
end;
$$;
revoke execute on function public.add_job_worker(uuid, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.add_job_worker(uuid, uuid, text, text, text, text, text) to authenticated;

-- A second guard for a worker inserted any other way (the insert policy makes
-- created_by the signed-in person).
create function private.cap_new_job_workers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_job_workers(new.job_id);
  if private.at_new_worker_limit(new.job_id) then
    raise exception 'New worker limit reached on this job' using errcode = 'OF001';
  end if;
  return new;
end;
$$;
revoke execute on function private.cap_new_job_workers() from public, anon, authenticated;

create trigger job_workers_z_cap
  before insert on public.job_workers
  for each row execute function private.cap_new_job_workers();
