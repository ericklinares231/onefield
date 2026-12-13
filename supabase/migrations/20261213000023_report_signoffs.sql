-- Reviewer sign-off (owner, 2026-12-12). A reviewer or admin saves a signature
-- once (drawn, or typed and written in cursive) and signs a visit's Daily Log
-- and Data Sheet with one tap. Signing freezes a copy: what was signed never
-- changes; a later change to the visit needs a new sign-off, and every one is
-- kept. A log can be signed only when nothing is missing (owner: no signing
-- with samples not counted yet). Both tables are written only by the server
-- (secret key) after it checks the session, the role and the visit; the
-- database checks the same rules again.
--
-- user_signatures: each saved signature (the newest is used); the image is in
--   the private "signatures" bucket at "<user id>/<signature id>.png".
-- report_signoffs: each sign-off of a visit's daily log: who (name, initials,
--   role), when, which signature, the frozen content and its hash.

-- SAVED SIGNATURES ------------------------------------------------------------
create table public.user_signatures (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  method text not null check (method in ('drawn', 'typed')),
  -- The name as typed, for a typed signature; null for a drawn one.
  typed_name text check (typed_name is null or length(trim(typed_name)) between 1 and 120),
  image_path text not null unique,
  bytes integer not null check (bytes between 1 and 1048576),
  created_at timestamptz not null default now(),
  check ((method = 'typed') = (typed_name is not null)),
  check (image_path = user_id::text || '/' || id::text || '.png')
);

create index user_signatures_user_idx on public.user_signatures (user_id, created_at);

alter table public.user_signatures enable row level security;
revoke all on public.user_signatures from anon;
revoke insert, update, delete on public.user_signatures from authenticated;

create policy "people see their own signatures"
  on public.user_signatures for select to authenticated
  using (user_id = (select auth.uid()));

-- SIGN-OFFS -------------------------------------------------------------------
create table public.report_signoffs (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  kind text not null check (kind = 'daily_log'),
  signed_by uuid not null references public.profiles (id),
  signer_name text not null check (length(trim(signer_name)) between 1 and 120),
  signer_initials text not null check (signer_initials ~ '^[A-Z]{1,4}$'),
  signer_role text not null check (signer_role in ('admin', 'reviewer')),
  signature_id uuid not null references public.user_signatures (id),
  signed_at timestamptz not null default now(),
  -- The signer's phone/computer time zone at signing, minutes east of UTC, to print the signed time.
  signer_utc_offset_minutes integer not null check (signer_utc_offset_minutes between -840 and 840),
  -- The daily log and data sheet exactly as signed, and their SHA-256.
  content jsonb not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict
);

create index report_signoffs_visit_idx on public.report_signoffs (visit_id, signed_at);
create index report_signoffs_visit_job_idx on public.report_signoffs (visit_id, job_id);
create index report_signoffs_firm_idx on public.report_signoffs (firm_id);
create index report_signoffs_signed_by_idx on public.report_signoffs (signed_by);
create index report_signoffs_signature_idx on public.report_signoffs (signature_id);

alter table public.report_signoffs enable row level security;
revoke all on public.report_signoffs from anon;
revoke insert, update, delete on public.report_signoffs from authenticated;

create policy "office and the visit's tech see sign-offs"
  on public.report_signoffs for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or exists (select 1 from public.visits v where v.id = visit_id and v.user_id = (select auth.uid()))
  );

-- Even from the server: the signer is an active admin or reviewer of the firm,
-- the role recorded is theirs, the visit is checked out, the signature is the
-- signer's own, and the time is the database's.
create function private.check_report_signoff()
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
  if not exists (select 1 from public.visits v where v.id = new.visit_id and v.firm_id = new.firm_id and v.checked_out_at is not null) then
    raise exception 'A visit is signed only after check-out' using errcode = '23514';
  end if;
  if not exists (select 1 from public.user_signatures s where s.id = new.signature_id and s.user_id = new.signed_by) then
    raise exception 'The signature is not the signer''s own' using errcode = '42501';
  end if;
  new.signed_at := now();
  return new;
end;
$$;
revoke execute on function private.check_report_signoff() from public, anon, authenticated;

create trigger report_signoffs_check
  before insert on public.report_signoffs
  for each row execute function private.check_report_signoff();

create function private.stamp_signature_created_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;
revoke execute on function private.stamp_signature_created_at() from public, anon, authenticated;

create trigger user_signatures_stamp
  before insert on public.user_signatures
  for each row execute function private.stamp_signature_created_at();

-- STORAGE: private; written and read only by the server (no policies for signed-in people).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signatures', 'signatures', false, 1048576, array['image/png']);
