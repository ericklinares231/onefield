-- IH field changes, step 2: a failing manometer stops work (the pilot firm's
-- IH, 2026-11-28; owner's answers 2026-11-29). Replaces the 2026-11-22
-- flag-only rule for the manometer only.
--
-- With containment, work can be authorized only on a passing reading (-0.020
-- in. w.c. or more negative). A failing reading or "no manometer on site"
-- means work is stopped. Without containment no reading is asked.
--
-- work_rechecks: after work is stopped or "not authorized yet" (for any
-- reason), the tech records the cause, what was fixed and, with containment, a
-- new reading. A passing re-check can authorize work; a failing one is kept
-- too, so the reviewer sees every attempt. Add-only, like the rest of the
-- visit. Pass/fail is worked out from the reading, never stored.

-- The re-check's inspection must be on the same visit.
alter table public.pre_work_inspections add constraint pre_work_inspections_id_visit_key unique (id, visit_id);

-- Does this reading pass? (-0.020 or more negative; numeric(5,3), so exact.)
create function private.pressure_passes(reading numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select reading is not null and reading <= -0.020;
$$;
revoke execute on function private.pressure_passes(numeric) from public, anon, authenticated;

-- AUTHORIZING AT THE INSPECTION ----------------------------------------------------
create function private.check_inspection_authorization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  containment text;
begin
  -- The insert policy's own rule, checked first (this runs as the database owner).
  if not private.is_my_open_visit(new.visit_id) then
    raise exception 'Inspections are added only to your own open visit' using errcode = '42501';
  end if;
  select b.containment into containment from public.visit_briefings b
  where b.id = new.briefing_id and b.visit_id = new.visit_id;
  if containment is null then
    raise exception 'Briefing not found' using errcode = '23503';
  end if;
  if new.work_authorized and containment <> 'none' and not private.pressure_passes(new.manometer_reading) then
    raise exception 'Work can''t be authorized until the containment pressure passes' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_inspection_authorization() from public, anon, authenticated;

create trigger pre_work_inspections_check_authorization
  before insert on public.pre_work_inspections
  for each row execute function private.check_inspection_authorization();

-- RE-CHECKS ----------------------------------------------------------------------
create table public.work_rechecks (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  inspection_id uuid not null,
  -- The tap time on the phone, or the time typed when entered later; saved_at is the server's.
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  cause text not null check (length(trim(cause)) between 1 and 500),
  fix text not null check (length(trim(fix)) between 1 and 500),
  -- In. w.c. as entered; required with containment, empty without.
  manometer_reading numeric(5, 3) check (manometer_reading between -9.999 and 9.999),
  work_authorized boolean not null,
  created_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (inspection_id, firm_id) references public.pre_work_inspections (id, firm_id) on delete restrict,
  foreign key (inspection_id, visit_id) references public.pre_work_inspections (id, visit_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0)
);

create index work_rechecks_inspection_idx on public.work_rechecks (inspection_id, at);
create index work_rechecks_inspection_visit_idx on public.work_rechecks (inspection_id, visit_id);
create index work_rechecks_visit_job_idx on public.work_rechecks (visit_id, job_id);
create index work_rechecks_firm_idx on public.work_rechecks (firm_id);
create index work_rechecks_created_by_idx on public.work_rechecks (created_by);

alter table public.work_rechecks enable row level security;
revoke all on public.work_rechecks from anon;

create policy "office sees firm re-checks, techs their own"
  on public.work_rechecks for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech adds a re-check to their own open visit"
  on public.work_rechecks for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_member(firm_id))
    and (select private.is_my_open_visit(visit_id))
  );

revoke update, delete on public.work_rechecks from authenticated;

-- The rules for a re-check, one at a time per inspection (runs as the database
-- owner to read the briefing, so it checks the visit is the caller's first):
--   only on an inspection where work isn't authorized yet;
--   with containment a reading is required (none without);
--   it authorizes work only when the reading passes.
create function private.check_work_recheck()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  insp record;
  containment text;
begin
  -- The same rule as the insert policy, checked first, so this function never
  -- answers about someone else's inspection.
  if not private.is_my_open_visit(new.visit_id) then
    raise exception 'Re-checks are added only to your own open visit' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.inspection_id::text, 3));
  -- Only an inspection on this same visit and firm (never answers about another).
  select i.work_authorized, i.briefing_id into insp from public.pre_work_inspections i
  where i.id = new.inspection_id and i.visit_id = new.visit_id and i.firm_id = new.firm_id;
  if insp.briefing_id is null then
    raise exception 'Inspection not found on this visit' using errcode = '23503';
  end if;
  select b.containment into containment from public.visit_briefings b where b.id = insp.briefing_id;
  if insp.work_authorized or exists (
    select 1 from public.work_rechecks r where r.inspection_id = new.inspection_id and r.work_authorized
  ) then
    raise exception 'Work is already authorized in this work area' using errcode = '23514';
  end if;
  if containment <> 'none' and new.manometer_reading is null then
    raise exception 'A re-check with containment needs a manometer reading' using errcode = '23514';
  end if;
  if containment = 'none' and new.manometer_reading is not null then
    raise exception 'No containment: a re-check takes no manometer reading' using errcode = '23514';
  end if;
  if new.work_authorized and containment <> 'none' and not private.pressure_passes(new.manometer_reading) then
    raise exception 'Work can''t be authorized until the containment pressure passes' using errcode = '23514';
  end if;
  new.saved_at := now();
  return new;
end;
$$;
revoke execute on function private.check_work_recheck() from public, anon, authenticated;

create trigger work_rechecks_check
  before insert on public.work_rechecks
  for each row execute function private.check_work_recheck();
