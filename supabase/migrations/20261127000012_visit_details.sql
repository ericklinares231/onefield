-- End of day: visit details, which fill the daily report header (address, on
-- site from/to, lunch, mileage, expenses). Total hours are calculated by the
-- app, never stored.
--
-- The tech can edit them (owner, 2026-11-27), but saved field data is never
-- overwritten (CLAUDE.md): each save is a new version, and the latest one
-- counts. The earlier versions are the record of what was changed and when.
-- Only the tech who made the visit writes them, before or after check-out;
-- the office reads them.

-- Helper: is this visit the signed-in person's own (open or checked out)?
create function private.is_my_visit(target_visit uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.visits v
    where v.id = target_visit and v.user_id = (select auth.uid())
  );
$$;

revoke execute on function private.is_my_visit(uuid) from public, anon;
grant execute on function private.is_my_visit(uuid) to authenticated;

create table public.visit_details (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  -- 1 for the first save; each edit adds the next number and points at the one it replaces.
  version integer not null check (version >= 1),
  replaces uuid,
  -- The phone-local date of the visit, worked out by the server from check-in.
  report_date date not null,
  address text not null check (length(trim(address)) between 1 and 200),
  on_site_from time not null,
  on_site_to time not null,
  lunch_minutes integer not null check (lunch_minutes >= 0),
  -- 0 = the tech tapped "None".
  mileage numeric(6, 1) not null check (mileage between 0 and 2000),
  expenses numeric(8, 2) not null check (expenses between 0 and 10000),
  -- The phone's time zone (minutes east of UTC), so taps show as the tech saw them.
  utc_offset_minutes integer not null check (utc_offset_minutes between -840 and 840),
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (id, visit_id),
  unique (visit_id, version),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  foreign key (replaces, visit_id) references public.visit_details (id, visit_id) on delete restrict,
  check ((version = 1) = (replaces is null)),
  check (on_site_to > on_site_from),
  check (lunch_minutes * interval '1 minute' < on_site_to - on_site_from)
);

create index visit_details_visit_firm_idx on public.visit_details (visit_id, firm_id);
create index visit_details_visit_job_idx on public.visit_details (visit_id, job_id);
create index visit_details_replaces_idx on public.visit_details (replaces, visit_id);
create index visit_details_firm_idx on public.visit_details (firm_id);
create index visit_details_created_by_idx on public.visit_details (created_by);

create trigger visit_details_stamp before insert on public.visit_details
  for each row execute function private.stamp_saved_at();

alter table public.visit_details enable row level security;
revoke all on public.visit_details from anon;
revoke update, delete on public.visit_details from authenticated;

create policy "office sees firm visit details, techs their own"
  on public.visit_details for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech adds visit details to their own visit"
  on public.visit_details for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_visit(visit_id))
  );
