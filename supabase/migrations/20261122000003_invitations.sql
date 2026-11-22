-- Invitations: how a firm admin adds someone to their firm.
--
-- The admin enters an email and a role. When that person signs in with that
-- email, claim_my_invitations() adds them to the firm. Nobody can join a firm
-- without an invitation from one of its admins.

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  email text not null
    check (email = lower(trim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  role text not null check (role in ('admin', 'reviewer', 'tech')),
  invited_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id),
  revoked_at timestamptz,
  check (accepted_at is null or revoked_at is null)
);

-- Only one open invitation per email per firm.
create unique index invitations_one_open_per_email
  on public.invitations (firm_id, email)
  where accepted_at is null and revoked_at is null;

create index invitations_email_open_idx
  on public.invitations (email)
  where accepted_at is null and revoked_at is null;

alter table public.invitations enable row level security;
revoke all on public.invitations from anon;

-- Only the firm's admins can see, create or cancel its invitations.
create policy "admins view invitations"
  on public.invitations for select to authenticated
  using ((select private.has_role(firm_id, array['admin'])));

create policy "admins create invitations"
  on public.invitations for insert to authenticated
  with check (
    (select private.has_role(firm_id, array['admin']))
    and invited_by = (select auth.uid())
    and accepted_at is null
    and accepted_by is null
    and revoked_at is null
  );

create policy "admins cancel open invitations"
  on public.invitations for update to authenticated
  using ((select private.has_role(firm_id, array['admin'])) and accepted_at is null)
  with check ((select private.has_role(firm_id, array['admin'])) and accepted_at is null);

-- Cancelling is the only change an admin can make (no rewriting the email or role).
revoke update on public.invitations from authenticated;
grant update (revoked_at) on public.invitations to authenticated;

-- Called right after someone signs in. Accepts every open invitation for the
-- signed-in person's confirmed email: adds (or re-activates) their membership
-- with the invited role. Returns how many invitations were accepted.
-- It only ever uses the caller's own verified email, never an argument.
create function public.claim_my_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_email text;
  accepted integer;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  select lower(u.email) into my_email
  from auth.users u
  where u.id = me and u.email_confirmed_at is not null;

  if my_email is null then
    return 0;
  end if;

  insert into public.memberships (firm_id, user_id, role, active)
  select distinct on (i.firm_id) i.firm_id, me, i.role, true
  from public.invitations i
  where i.email = my_email and i.accepted_at is null and i.revoked_at is null
  order by i.firm_id, i.created_at desc
  on conflict (firm_id, user_id)
    do update set role = excluded.role, active = true;

  update public.invitations i
  set accepted_at = now(), accepted_by = me
  where i.email = my_email and i.accepted_at is null and i.revoked_at is null;

  get diagnostics accepted = row_count;
  return accepted;
end;
$$;

revoke execute on function public.claim_my_invitations() from public, anon;
grant execute on function public.claim_my_invitations() to authenticated;
