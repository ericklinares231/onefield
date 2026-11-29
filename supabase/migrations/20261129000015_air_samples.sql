-- Air samples, step 1: samples and pumps (owner, 2026-11-29).
--
-- sample_types: each firm's own list of sample types (firm-editable later;
--   seeded with the pilot firm's list for every firm, and for new firms).
-- air_samples: one row per sample, made on the phone. The tech taps Start
--   pump (or enters the time later, with a reason) and later Stop pump.
--   Field records are add-only: the only change allowed is stopping a running
--   sample, once, by the tech who started it. Sample IDs are MMDDYY-NN and
--   unique per job, so a reused ID is refused.
-- clearance_areas: the containment size (SF) of a work area, typed once per
--   visit when its first clearance sample starts.
-- Analysis (fibers, f/cc) and minimums come in later steps.

-- SAMPLE TYPES ------------------------------------------------------------------
create table public.sample_types (
  firm_id uuid not null references public.firms (id) on delete cascade,
  code text not null check (code ~ '^[A-Z]{1,4}$'),
  label text not null check (length(trim(label)) between 1 and 60),
  -- What the type is for; the minimum checks count by purpose, never by code.
  purpose text not null check (purpose in ('blank', 'background', 'area', 'inside', 'personal', 'excursion', 'clearance')),
  sort_order integer not null,
  active boolean not null default true,
  primary key (firm_id, code)
);

alter table public.sample_types enable row level security;
revoke all on public.sample_types from anon;

create policy "members see their firm's sample types"
  on public.sample_types for select to authenticated
  using ((select private.is_member(firm_id)));

create policy "admins add sample types"
  on public.sample_types for insert to authenticated
  with check ((select private.has_role(firm_id, array['admin'])));

create policy "admins change sample types"
  on public.sample_types for update to authenticated
  using ((select private.has_role(firm_id, array['admin'])))
  with check ((select private.has_role(firm_id, array['admin'])));

-- Types are switched off, never deleted (old samples keep pointing at them).
revoke delete on public.sample_types from authenticated;
revoke update on public.sample_types from authenticated;
grant update (label, sort_order, active) on public.sample_types to authenticated;

-- The pilot firm's list (its IH, 2026-11-28).
create function private.seed_sample_types(target_firm uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.sample_types (firm_id, code, label, purpose, sort_order) values
    (target_firm, 'FB', 'Field blank', 'blank', 1),
    (target_firm, 'BG', 'Background', 'background', 2),
    (target_firm, 'EV', 'Environmental (outside containment)', 'area', 3),
    (target_firm, 'AB', 'Ambient or outside air', 'area', 4),
    (target_firm, 'IWA', 'Inside work area', 'inside', 5),
    (target_firm, 'BZ', 'Breathing zone (personal)', 'personal', 6),
    (target_firm, 'EX', 'Excursion', 'excursion', 7),
    (target_firm, 'FC', 'Final clearance', 'clearance', 8)
  on conflict do nothing;
$$;
revoke execute on function private.seed_sample_types(uuid) from public, anon, authenticated;

create function private.seed_new_firm_sample_types()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_sample_types(new.id);
  return new;
end;
$$;
revoke execute on function private.seed_new_firm_sample_types() from public, anon, authenticated;

create trigger firms_seed_sample_types
  after insert on public.firms
  for each row execute function private.seed_new_firm_sample_types();

select private.seed_sample_types(id) from public.firms;

-- AIR SAMPLES -------------------------------------------------------------------
create table public.air_samples (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  work_area text not null check (length(trim(work_area)) between 1 and 200),
  sample_code text not null check (sample_code ~ '^\d{6}-\d{2,3}$'),
  -- Copied from the firm's list when the sample starts, so editing the list
  -- later never changes a saved sample.
  sample_type text not null check (sample_type ~ '^[A-Z]{1,4}$'),
  purpose text not null check (purpose in ('blank', 'background', 'area', 'inside', 'personal', 'excursion', 'clearance')),
  method text not null check (method in ('PCM', 'TEM')),
  location text not null check (length(trim(location)) between 1 and 200),
  -- Minutes added to UTC to get the phone's local time (US Eastern standard
  -- time: -300), as in visit details, so minutes are worked out from local
  -- clock times like the paper sheet.
  utc_offset_minutes integer not null check (utc_offset_minutes between -840 and 840),
  -- Pump (none for a field blank).
  flow_pre_lpm numeric(5, 2) check (flow_pre_lpm > 0 and flow_pre_lpm <= 50),
  calibrated_at timestamptz,
  started_at timestamptz,
  start_entered_later boolean not null default false,
  start_reason text check (start_reason is null or length(trim(start_reason)) between 1 and 500),
  start_saved_at timestamptz not null default now(),
  stopped_at timestamptz,
  flow_post_lpm numeric(5, 2) check (flow_post_lpm > 0 and flow_post_lpm <= 50),
  stop_entered_later boolean not null default false,
  stop_reason text check (stop_reason is null or length(trim(stop_reason)) between 1 and 500),
  stop_saved_at timestamptz,
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (job_id, sample_code),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  -- The type must be on the firm's list.
  foreign key (firm_id, sample_type) references public.sample_types (firm_id, code) on delete restrict,
  -- A field blank has no pump; every other sample has a flow and a start.
  check (
    (purpose = 'blank' and flow_pre_lpm is null and started_at is null and stopped_at is null and flow_post_lpm is null)
    or (purpose <> 'blank' and flow_pre_lpm is not null and started_at is not null)
  ),
  check (stopped_at is null or stopped_at >= started_at),
  check ((stopped_at is null) = (flow_post_lpm is null)),
  check ((stopped_at is null) = (stop_saved_at is null)),
  check (not start_entered_later or start_reason is not null),
  check (not stop_entered_later or stop_reason is not null),
  -- A reason only with an entered-later time; stop details only with a stop.
  check (start_entered_later or start_reason is null),
  check (stop_entered_later or stop_reason is null),
  check (stopped_at is not null or not stop_entered_later)
);

create index air_samples_visit_idx on public.air_samples (visit_id);
create index air_samples_firm_idx on public.air_samples (firm_id);
create index air_samples_created_by_idx on public.air_samples (created_by);
create index air_samples_type_idx on public.air_samples (firm_id, sample_type);

alter table public.air_samples enable row level security;
revoke all on public.air_samples from anon;

create policy "office sees firm samples, techs their own"
  on public.air_samples for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech starts samples on their own open visit"
  on public.air_samples for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and stopped_at is null
    and (select private.is_member(firm_id))
    and (select private.is_my_open_visit(visit_id))
  );

-- The only change: the tech who started a running sample stops it, once.
create policy "tech stops their own running sample"
  on public.air_samples for update to authenticated
  using (created_by = (select auth.uid()) and stopped_at is null and purpose <> 'blank' and (select private.is_member(firm_id)))
  with check (created_by = (select auth.uid()));

revoke update, delete on public.air_samples from authenticated;
grant update (stopped_at, flow_post_lpm, stop_entered_later, stop_reason) on public.air_samples to authenticated;

-- The server's own save times, and the purpose from the firm's list, whatever
-- the app sends.
create function private.stamp_sample_saved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.start_saved_at := now();
    new.stop_saved_at := null;
    new.purpose := (
      select t.purpose from public.sample_types t
      where t.firm_id = new.firm_id and t.code = new.sample_type and t.active
    );
    if new.purpose is null then
      raise exception 'Sample type % is not on this firm''s list', new.sample_type using errcode = '23503';
    end if;
    if new.started_at is not null and new.started_at < (select v.checked_in_at from public.visits v where v.id = new.visit_id) then
      raise exception 'A sample can''t start before check-in' using errcode = '23514';
    end if;
  elsif new.stopped_at is not null and old.stopped_at is null then
    new.stop_saved_at := now();
    if new.stopped_at > now() + interval '5 minutes' then
      raise exception 'A sample can''t stop in the future' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger air_samples_stamp_saved_at
  before insert or update on public.air_samples
  for each row execute function private.stamp_sample_saved_at();

-- Sample IDs are given by the database, not the phone: MMDDYY-NN for the
-- phone's local date (of the start, or now for a field blank), next after the
-- highest number used on the job that day by anyone (a tech can only read
-- their own samples, so the phone can't know). One job at a time, so two
-- techs starting together never get the same number. A code sent by the app
-- is kept (the unique rule still refuses a duplicate).
create function private.assign_sample_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  prefix text;
  highest integer;
begin
  if new.sample_code is not null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.job_id::text, 0));
  prefix := to_char((coalesce(new.started_at, now()) + make_interval(mins => new.utc_offset_minutes)) at time zone 'UTC', 'MMDDYY');
  select coalesce(max(split_part(sample_code, '-', 2)::integer), 0) into highest
    from public.air_samples
    where job_id = new.job_id and split_part(sample_code, '-', 1) = prefix;
  new.sample_code := prefix || '-' || lpad((highest + 1)::text, 2, '0');
  return new;
end;
$$;
revoke execute on function private.assign_sample_code() from public, anon, authenticated;

-- Runs before the save-time stamp (triggers run in name order).
create trigger air_samples_a_assign_code
  before insert on public.air_samples
  for each row execute function private.assign_sample_code();

-- CLEARANCE AREAS ---------------------------------------------------------------
create table public.clearance_areas (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  work_area text not null check (length(trim(work_area)) between 1 and 200),
  square_feet integer not null check (square_feet > 0 and square_feet <= 1000000),
  saved_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (visit_id, work_area),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict
);

create index clearance_areas_firm_idx on public.clearance_areas (firm_id);
create index clearance_areas_created_by_idx on public.clearance_areas (created_by);

alter table public.clearance_areas enable row level security;
revoke all on public.clearance_areas from anon;

create policy "office sees firm clearance areas, techs their own"
  on public.clearance_areas for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

create policy "tech records a clearance area on their own open visit"
  on public.clearance_areas for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

revoke update, delete on public.clearance_areas from authenticated;

create trigger clearance_areas_stamp_saved_at
  before insert on public.clearance_areas
  for each row execute function private.stamp_saved_at();
