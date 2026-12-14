-- Sending a signed final report (owner, 2026-12-14): like a daily log
-- (20261213000024), a reviewer or admin sends the signed final report as a PDF from
-- their own phone or computer; OneField never sees who it went to. It records only
-- that a signed copy was sent: which one, by whom, how, and when. Add-only.

create table public.final_report_shares (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  signoff_id uuid not null references public.final_report_signoffs (id) on delete restrict,
  shared_by uuid not null references public.profiles (id),
  -- share_sheet: the phone's share sheet opened with the PDF and the person picked an app;
  -- email_app: the PDF was downloaded and a new email opened (the person attaches it).
  method text not null check (method in ('share_sheet', 'email_app')),
  shared_at timestamptz not null default now()
);

create index final_report_shares_signoff_idx on public.final_report_shares (signoff_id, shared_at);
create index final_report_shares_firm_idx on public.final_report_shares (firm_id);
create index final_report_shares_shared_by_idx on public.final_report_shares (shared_by);

alter table public.final_report_shares enable row level security;
revoke all on public.final_report_shares from anon;
revoke update, delete on public.final_report_shares from authenticated;

create policy "office sees what was sent"
  on public.final_report_shares for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])));

create policy "office records sending a signed final report of its own firm"
  on public.final_report_shares for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and shared_by = (select auth.uid())
    and exists (select 1 from public.final_report_signoffs s where s.id = signoff_id and s.firm_id = final_report_shares.firm_id)
  );

-- The time is the database's (the same stamp function as daily log sends).
create trigger final_report_shares_stamp
  before insert on public.final_report_shares
  for each row execute function private.stamp_report_share();
