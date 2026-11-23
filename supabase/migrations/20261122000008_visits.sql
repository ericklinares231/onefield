-- Visits (one trip to a site), the visit log (timed lines that become the
-- daily report's Summary of Activities), and the save log (every field save
-- attempt, success or failure, to measure whether offline mode is needed).
--
-- Times: "at" is when the tech tapped, from the phone; "saved_at" is when the
-- server received it. Both are kept, so a save retried later can't quietly
-- move a time. A line typed afterwards is marked "entered later" with a reason.
--
-- Field records are never deleted: log lines can't be edited or removed, and a
-- job with visits can't be deleted.

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  job_id uuid not null,
  user_id uuid not null references public.profiles (id),
  checked_in_at timestamptz not null,
  checked_in_saved_at timestamptz not null default now(),
  checked_out_at timestamptz,
  checked_out_saved_at timestamptz,
  checkout_entered_later boolean not null default false,
  checkout_reason text,
  unique (id, firm_id),
  unique (id, job_id),
  -- RESTRICT: a job with field work can't be deleted.
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete restrict,
  check (checked_out_at is null or checked_out_at >= checked_in_at),
  check ((checked_out_at is null) = (checked_out_saved_at is null)),
  check (not checkout_entered_later or length(trim(coalesce(checkout_reason, ''))) > 0)
);

-- A person can only be checked in at one place at a time.
create unique index visits_one_open_per_person on public.visits (user_id) where checked_out_at is null;
create index visits_job_firm_idx on public.visits (job_id, firm_id);
create index visits_firm_idx on public.visits (firm_id);

create table public.visit_log (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  kind text not null check (kind in ('arrival', 'note', 'departure')),
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  body text not null check (length(trim(body)) > 0 and length(body) <= 4000),
  entered_later boolean not null default false,
  later_reason text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0)
);

create index visit_log_visit_idx on public.visit_log (visit_id, at);
create index visit_log_firm_idx on public.visit_log (firm_id);
create index visit_log_created_by_idx on public.visit_log (created_by);
create index visit_log_visit_job_idx on public.visit_log (visit_id, job_id);

create table public.save_attempts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id),
  job_id uuid,
  visit_id uuid,
  action text not null check (length(action) between 1 and 40),
  ok boolean not null,
  error text check (error is null or length(error) <= 500),
  -- What the phone said about its connection when the save was tried.
  device_online boolean,
  tried_at timestamptz not null,
  logged_at timestamptz not null default now()
);

create index save_attempts_firm_idx on public.save_attempts (firm_id, logged_at desc);
create index save_attempts_user_idx on public.save_attempts (user_id);

-- Helper: does this job accept field work right now (not complete), and is the
-- signed-in person assigned to it?
create function private.can_work_job(target_job uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_assigned(target_job)
    and exists (select 1 from public.jobs j where j.id = target_job and j.status <> 'complete');
$$;

-- Helper: is this the signed-in person's own visit, still open?
create function private.is_my_open_visit(target_visit uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.visits v
    where v.id = target_visit and v.user_id = (select auth.uid()) and v.checked_out_at is null
  );
$$;

revoke execute on function private.can_work_job(uuid) from public, anon;
revoke execute on function private.is_my_open_visit(uuid) from public, anon;
grant execute on function private.can_work_job(uuid) to authenticated;
grant execute on function private.is_my_open_visit(uuid) to authenticated;

-- Fill in the server's own time on every save, whatever the app sends.
create function private.stamp_saved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'visits' then
    if tg_op = 'INSERT' then
      new.checked_in_saved_at := now();
    elsif new.checked_out_at is not null and old.checked_out_at is null then
      new.checked_out_saved_at := now();
    end if;
  else
    new.saved_at := now();
  end if;
  return new;
end;
$$;

create trigger visits_stamp before insert or update on public.visits
  for each row execute function private.stamp_saved_at();
create trigger visit_log_stamp before insert on public.visit_log
  for each row execute function private.stamp_saved_at();

alter table public.visits enable row level security;
alter table public.visit_log enable row level security;
alter table public.save_attempts enable row level security;
revoke all on public.visits, public.visit_log, public.save_attempts from anon;

-- VISITS
create policy "office sees firm visits, techs see their own"
  on public.visits for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or user_id = (select auth.uid())
  );

create policy "assigned tech checks in"
  on public.visits for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and checked_out_at is null
    and (select private.can_work_job(job_id))
  );

-- Only the tech checks themselves out, once.
create policy "tech checks out"
  on public.visits for update to authenticated
  using (user_id = (select auth.uid()) and checked_out_at is null)
  with check (user_id = (select auth.uid()));

revoke update on public.visits from authenticated;
grant update (checked_out_at, checked_out_saved_at, checkout_entered_later, checkout_reason)
  on public.visits to authenticated;
revoke delete on public.visits from authenticated;

-- VISIT LOG (add-only)
create policy "office sees firm log, techs see their own visits' log"
  on public.visit_log for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech adds lines to their own open visit"
  on public.visit_log for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

revoke update, delete on public.visit_log from authenticated;

-- SAVE LOG (add-only; admins read it)
create policy "members log their own save attempts"
  on public.save_attempts for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.user_in_firm(firm_id, (select auth.uid())))
  );

create policy "admins read the firm's save log"
  on public.save_attempts for select to authenticated
  using ((select private.has_role(firm_id, array['admin'])));

revoke update, delete on public.save_attempts from authenticated;
