-- Sending a signed report (owner, 2026-12-13). A reviewer or admin sends a
-- signed daily log as a PDF from their own phone or computer (the share sheet,
-- or their email app); OneField never sees who it went to. It records only
-- that a signed copy was sent: which one, by whom, how, and when. Add-only.

create table public.report_shares (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  signoff_id uuid not null references public.report_signoffs (id) on delete restrict,
  shared_by uuid not null references public.profiles (id),
  -- share_sheet: the phone's share sheet opened with the PDF attached and the person picked an app;
  -- email_app: the PDF was downloaded and a new email opened (the person attaches it).
  method text not null check (method in ('share_sheet', 'email_app')),
  shared_at timestamptz not null default now()
);

create index report_shares_signoff_idx on public.report_shares (signoff_id, shared_at);
create index report_shares_firm_idx on public.report_shares (firm_id);
create index report_shares_shared_by_idx on public.report_shares (shared_by);

alter table public.report_shares enable row level security;
revoke all on public.report_shares from anon;
revoke update, delete on public.report_shares from authenticated;

create policy "office sees what was sent"
  on public.report_shares for select to authenticated
  using ((select private.has_role(firm_id, array['admin', 'reviewer'])));

create policy "office records sending a signed copy of its own firm"
  on public.report_shares for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    and shared_by = (select auth.uid())
    and exists (select 1 from public.report_signoffs s where s.id = signoff_id and s.firm_id = report_shares.firm_id)
  );

-- The time is the database's.
create function private.stamp_report_share()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.shared_at := now();
  return new;
end;
$$;
revoke execute on function private.stamp_report_share() from public, anon, authenticated;

create trigger report_shares_stamp
  before insert on public.report_shares
  for each row execute function private.stamp_report_share();
