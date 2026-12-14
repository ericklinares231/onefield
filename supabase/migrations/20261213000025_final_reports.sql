-- Final reports (owner, 2026-12-13). A job's final report is built by the app
-- from the signed daily logs and the firm's own wording; Claude drafts only the
-- description, and every sentence names the records it came from. Anyone on the
-- job (the firm's office, or a tech assigned to it) can edit the letter and the
-- description before signing; every save is a new version and every version is
-- kept. Only a reviewer or admin signs; signing freezes a copy, like a daily log.
--
-- profiles.report_titles: the titles printed under a signer's name.
-- firm_report_wording: the firm's standard paragraphs and state sentences (admins edit).
-- final_reports: a job's report as it is now (letter, description, version).
-- final_report_versions: every save, add-only (who, when, how: Claude's draft,
--   an edit, a change asked of Claude, the letter).
-- ai_requests: each request to Claude, so drafting can be limited per hour.
-- final_report_signoffs: each signed copy, frozen with its hash.

-- SIGNER TITLES ---------------------------------------------------------------
alter table public.profiles
  add column report_titles text check (report_titles is null or length(report_titles) <= 300);
comment on column public.profiles.report_titles is 'Titles printed under the name on a signed final report, one per line.';

-- FIRM WORDING ----------------------------------------------------------------
create table public.firm_report_wording (
  firm_id uuid primary key references public.firms (id) on delete cascade,
  -- The app checks the shape (lib/reports/firm-wording.ts); the database keeps it an object of a sane size.
  wording jsonb not null check (jsonb_typeof(wording) = 'object' and pg_column_size(wording) < 65536),
  updated_by uuid not null references public.profiles (id),
  updated_at timestamptz not null default now()
);
create index firm_report_wording_updated_by_idx on public.firm_report_wording (updated_by);

alter table public.firm_report_wording enable row level security;
revoke all on public.firm_report_wording from anon;
revoke delete on public.firm_report_wording from authenticated;

create policy "members read the firm's wording"
  on public.firm_report_wording for select to authenticated
  using ((select private.is_member(firm_id)));
create policy "admins write the firm's wording"
  on public.firm_report_wording for insert to authenticated
  with check ((select private.has_role(firm_id, array['admin'])) and updated_by = (select auth.uid()));
create policy "admins change the firm's wording"
  on public.firm_report_wording for update to authenticated
  using ((select private.has_role(firm_id, array['admin'])))
  with check ((select private.has_role(firm_id, array['admin'])) and updated_by = (select auth.uid()));

create function private.stamp_wording()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.stamp_wording() from public, anon, authenticated;
create trigger firm_report_wording_stamp
  before insert or update on public.firm_report_wording
  for each row execute function private.stamp_wording();

-- REPORTS AND VERSIONS --------------------------------------------------------
create table public.final_reports (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  job_id uuid not null unique,
  letter jsonb check (letter is null or (jsonb_typeof(letter) = 'object' and pg_column_size(letter) < 16384)),
  sections jsonb check (sections is null or (jsonb_typeof(sections) = 'object' and pg_column_size(sections) < 262144)),
  -- The sign-offs of the daily logs the description was drafted from.
  based_on uuid[] not null default '{}',
  version integer not null check (version >= 1),
  updated_by uuid not null references public.profiles (id),
  updated_at timestamptz not null default now(),
  unique (id, firm_id),
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete restrict
);
create index final_reports_job_firm_idx on public.final_reports (job_id, firm_id);
create index final_reports_updated_by_idx on public.final_reports (updated_by);

create table public.final_report_versions (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  report_id uuid not null,
  version integer not null check (version >= 1),
  kind text not null check (kind in ('draft', 'edit', 'change', 'letter')),
  -- What was asked of Claude, for a change.
  request text check (request is null or length(request) between 1 and 1000),
  letter jsonb,
  sections jsonb,
  based_on uuid[] not null default '{}',
  saved_by uuid not null references public.profiles (id),
  saved_at timestamptz not null default now(),
  unique (report_id, version),
  foreign key (report_id, firm_id) references public.final_reports (id, firm_id) on delete restrict
);
create index final_report_versions_firm_idx on public.final_report_versions (report_id, firm_id);
create index final_report_versions_saved_by_idx on public.final_report_versions (saved_by);

alter table public.final_reports enable row level security;
alter table public.final_report_versions enable row level security;
revoke all on public.final_reports, public.final_report_versions from anon;
-- Saved only through save_final_report (below), never written directly.
revoke insert, update, delete on public.final_reports, public.final_report_versions from authenticated;

create policy "the office and the job's techs see its report"
  on public.final_reports for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])) or (select private.is_assigned(job_id)));
create policy "the office and the job's techs see its versions"
  on public.final_report_versions for select to authenticated
  using (exists (
    select 1 from public.final_reports r
    where r.id = report_id
      and ((select private.has_role(r.firm_id, array['admin', 'reviewer'])) or (select private.is_assigned(r.job_id)))
  ));

-- Saves the report as a new version. p_expected is the version the person
-- started from: if someone else saved in between, nothing is saved (40001)
-- and they reload; nothing is ever overwritten silently.
create function public.save_final_report(
  p_job uuid, p_expected integer, p_kind text, p_letter jsonb, p_sections jsonb, p_request text, p_based_on uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_firm uuid;
  v_report uuid;
  v_version integer;
  v_user uuid := (select auth.uid());
begin
  select j.firm_id into v_firm from public.jobs j where j.id = p_job;
  if v_firm is null
     or not ((select private.has_role(v_firm, array['admin', 'reviewer'])) or (select private.is_assigned(p_job))) then
    raise exception 'Only the office and the job''s techs edit its report' using errcode = '42501';
  end if;
  if p_kind not in ('draft', 'edit', 'change', 'letter') then
    raise exception 'Unknown kind of save' using errcode = '22023';
  end if;
  if p_kind = 'change' and nullif(trim(coalesce(p_request, '')), '') is null then
    raise exception 'A change saves what was asked' using errcode = '22023';
  end if;
  -- Every sign-off it was drafted from is a daily log of this job.
  if exists (select 1 from unnest(coalesce(p_based_on, '{}')) b(id)
             where not exists (select 1 from public.report_signoffs s where s.id = b.id and s.job_id = p_job and s.firm_id = v_firm)) then
    raise exception 'A daily log sign-off isn''t from this job' using errcode = '22023';
  end if;

  select r.id, r.version into v_report, v_version from public.final_reports r where r.job_id = p_job for update;
  if coalesce(v_version, 0) <> p_expected then
    raise exception 'Someone else saved this report in the meantime. Reload to see their changes.' using errcode = '40001';
  end if;
  v_version := p_expected + 1;
  if v_report is null then
    insert into public.final_reports (firm_id, job_id, letter, sections, based_on, version, updated_by)
    values (v_firm, p_job, p_letter, p_sections, coalesce(p_based_on, '{}'), v_version, v_user)
    returning id into v_report;
  else
    update public.final_reports
       set letter = p_letter, sections = p_sections, based_on = coalesce(p_based_on, '{}'),
           version = v_version, updated_by = v_user, updated_at = now()
     where id = v_report;
  end if;
  insert into public.final_report_versions (firm_id, report_id, version, kind, request, letter, sections, based_on, saved_by)
  values (v_firm, v_report, v_version, p_kind, nullif(trim(coalesce(p_request, '')), ''), p_letter, p_sections, coalesce(p_based_on, '{}'), v_user);
  return v_version;
end;
$$;
revoke execute on function public.save_final_report(uuid, integer, text, jsonb, jsonb, text, uuid[]) from public, anon;
grant execute on function public.save_final_report(uuid, integer, text, jsonb, jsonb, text, uuid[]) to authenticated;

-- REQUESTS TO CLAUDE (a limit per hour) ----------------------------------------
create table public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  job_id uuid not null,
  user_id uuid not null references public.profiles (id),
  purpose text not null check (purpose in ('final_report_draft', 'final_report_change')),
  requested_at timestamptz not null default now(),
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete cascade
);
create index ai_requests_user_idx on public.ai_requests (user_id, requested_at);
create index ai_requests_firm_idx on public.ai_requests (firm_id, requested_at);
create index ai_requests_job_firm_idx on public.ai_requests (job_id, firm_id);

alter table public.ai_requests enable row level security;
revoke all on public.ai_requests from anon;
revoke insert, update, delete on public.ai_requests from authenticated;
create policy "admins see the firm's requests to Claude"
  on public.ai_requests for select to authenticated
  using ((select private.has_role(firm_id, array['admin'])));

-- Notes one request to Claude, or says no: at most 20 an hour per person and 60 per firm.
create function public.claim_ai_request(p_job uuid, p_purpose text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_firm uuid;
  v_user uuid := (select auth.uid());
begin
  select j.firm_id into v_firm from public.jobs j where j.id = p_job;
  if v_firm is null
     or not ((select private.has_role(v_firm, array['admin', 'reviewer'])) or (select private.is_assigned(p_job))) then
    raise exception 'Only the office and the job''s techs draft its report' using errcode = '42501';
  end if;
  -- One at a time per firm, so two quick taps can't both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('ai_requests:' || v_firm::text));
  if (select count(*) from public.ai_requests a where a.user_id = v_user and a.requested_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.ai_requests a where a.firm_id = v_firm and a.requested_at > now() - interval '1 hour') >= 60 then
    return false;
  end if;
  insert into public.ai_requests (firm_id, job_id, user_id, purpose) values (v_firm, p_job, v_user, p_purpose);
  return true;
end;
$$;
revoke execute on function public.claim_ai_request(uuid, text) from public, anon;
grant execute on function public.claim_ai_request(uuid, text) to authenticated;

-- SIGNED COPIES ---------------------------------------------------------------
create table public.final_report_signoffs (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  report_id uuid not null,
  report_version integer not null,
  signed_by uuid not null references public.profiles (id),
  signer_name text not null check (length(trim(signer_name)) between 1 and 120),
  signer_titles text[] not null default '{}',
  signer_role text not null check (signer_role in ('admin', 'reviewer')),
  signature_id uuid not null references public.user_signatures (id),
  signed_at timestamptz not null default now(),
  signer_utc_offset_minutes integer not null check (signer_utc_offset_minutes between -840 and 840),
  -- The report exactly as signed (with the daily logs it appends), and its SHA-256.
  content jsonb not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  foreign key (report_id, firm_id) references public.final_reports (id, firm_id) on delete restrict,
  foreign key (job_id, firm_id) references public.jobs (id, firm_id) on delete restrict,
  foreign key (report_id, report_version) references public.final_report_versions (report_id, version) on delete restrict
);
create index final_report_signoffs_report_idx on public.final_report_signoffs (report_id, signed_at);
create index final_report_signoffs_firm_idx on public.final_report_signoffs (report_id, firm_id);
create index final_report_signoffs_job_idx on public.final_report_signoffs (job_id, firm_id);
create index final_report_signoffs_signed_by_idx on public.final_report_signoffs (signed_by);
create index final_report_signoffs_signature_idx on public.final_report_signoffs (signature_id);
create index final_report_signoffs_version_idx on public.final_report_signoffs (report_id, report_version);

alter table public.final_report_signoffs enable row level security;
revoke all on public.final_report_signoffs from anon;
revoke insert, update, delete on public.final_report_signoffs from authenticated;
create policy "the office and the job's techs see signed reports"
  on public.final_report_signoffs for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])) or (select private.is_assigned(job_id)));

-- Even from the server: the signer is an active admin or reviewer of the firm in
-- the role recorded, the signature is their own, the version signed is the
-- report's current one and belongs to this job, and the time is the database's.
create function private.check_final_report_signoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = new.firm_id and m.user_id = new.signed_by and m.active and m.role = new.signer_role
  ) then
    raise exception 'Only the firm''s reviewers and admins sign reports' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_signatures s where s.id = new.signature_id and s.user_id = new.signed_by) then
    raise exception 'The signature is not the signer''s own' using errcode = '42501';
  end if;
  if not exists (select 1 from public.final_reports r where r.id = new.report_id and r.job_id = new.job_id and r.version = new.report_version) then
    raise exception 'The report changed since it was opened. Reload and sign again.' using errcode = '40001';
  end if;
  new.signed_at := now();
  return new;
end;
$$;
revoke execute on function private.check_final_report_signoff() from public, anon, authenticated;
create trigger final_report_signoffs_check
  before insert on public.final_report_signoffs
  for each row execute function private.check_final_report_signoff();
