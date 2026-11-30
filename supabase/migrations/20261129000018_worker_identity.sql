-- Air samples, step 4: personal samples and worker identity (owner, 2026-11-29).
--
-- CLAUDE.md: personal-sample worker data (full name, last 4 of SSN) lives
-- encrypted in its own table, readable only by the firm's reviewer and admin,
-- never sent to the AI, deleted only on a schedule the firm sets (no default).
-- A full SSN is never stored.
--
-- job_workers: a worker on a job: their number on the job, initials (shown on
--   field screens: owner's choice), and a keyed hash of name + last 4 made on
--   the server, so the same worker typed on another day is found again without
--   decrypting anything. Seen by the office and the job's assigned techs.
-- job_worker_identities: the name and last 4, encrypted on the server
--   (AES-256-GCM; the key is a server secret, never in the database). Techs add
--   them but can't read them back; only reviewers and admins can.
-- worker_identity_views: every time a reviewer or admin opens identities.
-- worker_data_rules: the firm's deletion schedule, as versions (none = keep).
--   A daily job deletes identities N months after their job was completed.
-- air_samples.worker_id: personal (BZ) and excursion (EX) samples name their
--   worker; other samples don't.
-- jobs.completed_at: when the job was marked complete (the schedule counts
--   from it).

-- JOB COMPLETED AT --------------------------------------------------------------
alter table public.jobs add column completed_at timestamptz;
-- Jobs already complete: counted from today (the date they were completed
-- wasn't recorded), which only ever delays a deletion.
update public.jobs set completed_at = now() where status = 'complete';

create function private.stamp_job_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'complete' and old.status is distinct from 'complete' then
    new.completed_at := now();
  elsif new.status <> 'complete' then
    new.completed_at := null;
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;

create trigger jobs_stamp_completed_at
  before update on public.jobs
  for each row execute function private.stamp_job_completed_at();

-- JOB WORKERS -------------------------------------------------------------------
create table public.job_workers (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  -- The visit the worker was first entered on (an open visit of the tech).
  visit_id uuid not null,
  number integer not null check (number > 0),
  initials text not null check (initials ~ '^[A-Z]{1,3}$'),
  -- HMAC-SHA256 (server key) of the job, name and last 4: never the data itself.
  match_hash text not null check (match_hash ~ '^[0-9a-f]{64}$'),
  identity_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (job_id, match_hash),
  unique (job_id, number),
  unique (id, firm_id),
  unique (id, job_id),
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict
);

create index job_workers_firm_idx on public.job_workers (firm_id);
create index job_workers_visit_idx on public.job_workers (visit_id);
create index job_workers_created_by_idx on public.job_workers (created_by);

alter table public.job_workers enable row level security;
revoke all on public.job_workers from anon;

create policy "office and assigned techs see a job's workers"
  on public.job_workers for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
  );

create policy "tech adds a worker on their own open visit"
  on public.job_workers for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and identity_deleted_at is null
    and (select private.is_member(firm_id))
    and (select private.is_my_open_visit(visit_id))
  );

revoke update, delete on public.job_workers from authenticated;

-- The worker's number on the job (next after the highest, one at a time per
-- job) and the server's time, whatever the app sends.
create function private.number_job_worker()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.job_id::text, 2));
  select coalesce(max(w.number), 0) + 1 into new.number from public.job_workers w where w.job_id = new.job_id;
  new.created_at := now();
  return new;
end;
$$;
revoke execute on function private.number_job_worker() from public, anon, authenticated;

create trigger job_workers_number
  before insert on public.job_workers
  for each row execute function private.number_job_worker();

-- IDENTITIES (ENCRYPTED) --------------------------------------------------------
create table public.job_worker_identities (
  worker_id uuid primary key,
  firm_id uuid not null,
  -- "v1:" + base64(iv | tag | ciphertext), made on the server.
  name_enc text not null check (name_enc ~ '^v1:[A-Za-z0-9+/=]+$' and length(name_enc) between 23 and 2003),
  last4_enc text not null check (last4_enc ~ '^v1:[A-Za-z0-9+/=]+$' and length(last4_enc) between 23 and 203),
  -- Which server key encrypted it (for key changes later).
  key_id text not null check (key_id ~ '^[a-z0-9-]{1,20}$'),
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (worker_id, firm_id) references public.job_workers (id, firm_id) on delete cascade
);

create index job_worker_identities_firm_idx on public.job_worker_identities (firm_id);
create index job_worker_identities_created_by_idx on public.job_worker_identities (created_by);

alter table public.job_worker_identities enable row level security;
revoke all on public.job_worker_identities from anon;

create policy "reviewers and admins read worker identities"
  on public.job_worker_identities for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])));

-- Only for a worker the same person just added (in the same save).
create policy "the tech who added the worker adds the identity"
  on public.job_worker_identities for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_member(firm_id))
    and exists (
      select 1 from public.job_workers w
      where w.id = worker_id and w.firm_id = job_worker_identities.firm_id
        and w.created_by = (select auth.uid()) and w.identity_deleted_at is null
    )
  );

revoke update, delete on public.job_worker_identities from authenticated;

create function private.stamp_identity_created_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

create trigger job_worker_identities_stamp
  before insert on public.job_worker_identities
  for each row execute function private.stamp_identity_created_at();

-- Add a worker and their identity together, or find the worker already on the
-- job (same hash). Runs as the caller, so every rule above applies.
create function public.add_job_worker(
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

-- VIEW LOG ----------------------------------------------------------------------
create table public.worker_identity_views (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  worker_id uuid not null,
  viewed_at timestamptz not null default now(),
  viewed_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (worker_id, firm_id) references public.job_workers (id, firm_id) on delete restrict
);

create index worker_identity_views_firm_idx on public.worker_identity_views (firm_id, viewed_at);
create index worker_identity_views_worker_idx on public.worker_identity_views (worker_id);
create index worker_identity_views_viewed_by_idx on public.worker_identity_views (viewed_by);

alter table public.worker_identity_views enable row level security;
revoke all on public.worker_identity_views from anon;

create policy "admins see the view log"
  on public.worker_identity_views for select to authenticated
  using ((select private.has_role(firm_id, array['admin'])));

create policy "reviewers and admins log their own views"
  on public.worker_identity_views for insert to authenticated
  with check (
    viewed_by = (select auth.uid())
    and (select private.has_role(firm_id, array['admin', 'reviewer']))
  );

revoke update, delete on public.worker_identity_views from authenticated;

create function private.stamp_viewed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.viewed_at := now();
  return new;
end;
$$;

create trigger worker_identity_views_stamp
  before insert on public.worker_identity_views
  for each row execute function private.stamp_viewed_at();

-- SAMPLES NAME THEIR WORKER -----------------------------------------------------
alter table public.air_samples add column worker_id uuid;
alter table public.air_samples
  add constraint air_samples_worker_fkey foreign key (worker_id, job_id) references public.job_workers (id, job_id) on delete restrict;
-- Only personal and excursion samples name a worker (every row) ...
alter table public.air_samples
  add constraint air_samples_worker_check check (worker_id is null or purpose in ('personal', 'excursion'));

-- ... and every new one must (samples saved before this change keep no worker,
-- and can still be stopped). Runs after the purpose is filled in from the
-- firm's list (triggers run in name order).
create function private.require_sample_worker()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.purpose in ('personal', 'excursion') and new.worker_id is null then
    raise exception 'A personal or excursion sample names its worker' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger air_samples_z_require_worker
  before insert on public.air_samples
  for each row execute function private.require_sample_worker();
create index air_samples_worker_idx on public.air_samples (worker_id);

-- DELETION SCHEDULE -------------------------------------------------------------
create table public.worker_data_rules (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  -- Months after a job is completed; null = keep (don't delete).
  delete_after_months integer check (delete_after_months between 1 and 120),
  saved_at timestamptz not null default now(),
  saved_by uuid not null default auth.uid() references public.profiles (id)
);

create index worker_data_rules_firm_idx on public.worker_data_rules (firm_id, saved_at);
create index worker_data_rules_saved_by_idx on public.worker_data_rules (saved_by);

alter table public.worker_data_rules enable row level security;
revoke all on public.worker_data_rules from anon;

create policy "office sees the deletion schedule"
  on public.worker_data_rules for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])));

create policy "admins set the deletion schedule"
  on public.worker_data_rules for insert to authenticated
  with check (
    saved_by = (select auth.uid())
    and (select private.has_role(firm_id, array['admin']))
  );

revoke update, delete on public.worker_data_rules from authenticated;

-- The exact clock time (not the transaction's), so two versions never tie.
create function private.stamp_rule_saved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.saved_at := clock_timestamp();
  return new;
end;
$$;

create trigger worker_data_rules_stamp
  before insert on public.worker_data_rules
  for each row execute function private.stamp_rule_saved_at();

-- The daily deletion: for each firm whose newest rule sets a number of months,
-- delete the identities of workers on jobs completed longer ago than that. The
-- worker row stays (initials, number, samples), marked with when its identity
-- was deleted. Returns how many identities were deleted.
create function private.delete_due_worker_identities()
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
      and j.status = 'complete'
      and j.completed_at is not null
      and j.completed_at < now() - make_interval(months => rules.delete_after_months)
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

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
select cron.schedule('delete-due-worker-identities', '17 7 * * *', 'select private.delete_due_worker_identities()');
