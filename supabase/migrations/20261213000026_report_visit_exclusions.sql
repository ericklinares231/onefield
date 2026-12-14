-- Leaving a visit out of the final report (owner, 2026-12-13). A visit with no
-- work recorded (a cancelled trip, a test) can't have a daily log, and visits
-- are never deleted, so the office marks it "not part of the final report" with
-- a reason. The visit itself never changes. Add-only: putting it back is a new
-- row (excluded = false); the newest row for a visit decides, and every row
-- stays as the history (who, when, why).

create table public.report_visit_exclusions (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  excluded boolean not null,
  reason text not null check (length(trim(reason)) between 3 and 300),
  decided_by uuid not null references public.profiles (id),
  decided_at timestamptz not null default now(),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict
);
create index report_visit_exclusions_visit_idx on public.report_visit_exclusions (visit_id, decided_at);
create index report_visit_exclusions_visit_firm_idx on public.report_visit_exclusions (visit_id, firm_id);
create index report_visit_exclusions_visit_job_idx on public.report_visit_exclusions (visit_id, job_id);
create index report_visit_exclusions_job_idx on public.report_visit_exclusions (job_id);
create index report_visit_exclusions_decided_by_idx on public.report_visit_exclusions (decided_by);

alter table public.report_visit_exclusions enable row level security;
revoke all on public.report_visit_exclusions from anon;
revoke update, delete on public.report_visit_exclusions from authenticated;

create policy "the office and the job's techs see what was left out"
  on public.report_visit_exclusions for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])) or (select private.is_assigned(job_id)));

create policy "the office leaves a visit out, as themselves"
  on public.report_visit_exclusions for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and decided_by = (select auth.uid())
  );

-- The time is the database's.
create function private.stamp_visit_exclusion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.decided_at := now();
  return new;
end;
$$;
revoke execute on function private.stamp_visit_exclusion() from public, anon, authenticated;
create trigger report_visit_exclusions_stamp
  before insert on public.report_visit_exclusions
  for each row execute function private.stamp_visit_exclusion();
