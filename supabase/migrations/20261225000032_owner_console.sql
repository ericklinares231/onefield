-- Owner console (owner, 2026-12-25): the app's owner creates customer firms and
-- invites each one's first admin; the firm's admin then invites their own people.
-- Decisions (docs/decisions.md, 2026-12-25):
-- - Being the app owner is a separate list, never a firm role. Owners are added only
--   by a migration like this one. The firm-data rules (is_member, has_role and every
--   policy) never look at it: the owner sees a firm's data only as an invited member.
-- - The console shows each firm's name, status, setup done / not done and counts.
--   Never jobs, clients, people's names or reports; an email only for an admin
--   invitation still waiting.
-- - Every owner action goes in an add-only owner log.
-- - Firms get a status (pilot, active, suspended, leaving, test). Stored and shown for
--   now; nothing is ever deleted.
-- - Invitations expire after 7 days (an old admin invitation is the riskiest kind).
-- - A firm always keeps at least one active admin.

-- 1. The app owners. Row security on, no policies, no grants: nobody reads or writes
--    it through the API. Only the owner-console functions below consult it.
create table public.app_owners (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.app_owners enable row level security;
revoke all on public.app_owners from anon, authenticated;

insert into public.app_owners (user_id) values ('35a200bb-5c05-442e-b83a-0a142f10f0e0');

create function private.is_app_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_owners o where o.user_id = (select auth.uid()));
$$;
revoke execute on function private.is_app_owner() from public, anon;
grant execute on function private.is_app_owner() to authenticated;

-- The app asks this to show the owner console link (true or false, nothing else).
create function public.am_i_app_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_app_owner();
$$;
revoke execute on function public.am_i_app_owner() from public, anon;
grant execute on function public.am_i_app_owner() to authenticated;

-- 2. Firm status.
alter table public.firms
  add column status text not null default 'active'
    check (status in ('pilot', 'active', 'suspended', 'leaving', 'test')),
  add column status_changed_at timestamptz not null default now();

-- 3. The owner log: add-only.
create table public.app_owner_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  action text not null check (action in ('create firm', 'invite admin', 'set status')),
  firm_id uuid not null references public.firms (id),
  detail text not null check (length(detail) between 1 and 300),
  at timestamptz not null default now()
);
create index app_owner_log_firm_idx on public.app_owner_log (firm_id);
create index app_owner_log_owner_idx on public.app_owner_log (owner_id);
alter table public.app_owner_log enable row level security;
revoke all on public.app_owner_log from anon, authenticated;

create function private.refuse_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The owner log is add-only';
end;
$$;
create trigger app_owner_log_add_only
  before update or delete on public.app_owner_log
  for each row execute function private.refuse_change();

-- 4. Invitations expire after 7 days. Open ones already sent get 7 days from now.
alter table public.invitations
  add column expires_at timestamptz not null default (now() + interval '7 days');

-- An expired invitation no longer blocks inviting the same email again: a new
-- invitation cancels the expired open one first. And no invitation lasts longer
-- than 7 days.
create function private.cancel_expired_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Never longer than 7 days, whatever the insert asked for.
  if new.expires_at > now() + interval '7 days' then
    new.expires_at := now() + interval '7 days';
  end if;
  update public.invitations i
  set revoked_at = now()
  where i.firm_id = new.firm_id and i.email = new.email
    and i.accepted_at is null and i.revoked_at is null and i.expires_at <= now();
  return new;
end;
$$;
create trigger invitations_cancel_expired
  before insert on public.invitations
  for each row execute function private.cancel_expired_invitation();

-- Claiming accepts only invitations that haven't expired.
create or replace function public.claim_my_invitations()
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
  where i.email = my_email and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.firm_id, i.created_at desc
  on conflict (firm_id, user_id)
    do update set role = excluded.role, active = true;

  update public.invitations i
  set accepted_at = now(), accepted_by = me
  where i.email = my_email and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();

  get diagnostics accepted = row_count;
  return accepted;
end;
$$;
revoke execute on function public.claim_my_invitations() from public, anon;
grant execute on function public.claim_my_invitations() to authenticated;

-- 5. A firm always keeps at least one active admin: refuse a change or removal that
--    would leave it with none (two admins removing each other at once included).
create function private.keep_an_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f uuid := old.firm_id;
begin
  if not (old.role = 'admin' and old.active) then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'admin' and new.active then
    return new;
  end if;
  -- Lock the firm's admin rows so two changes at once can't both pass.
  perform 1 from public.memberships m where m.firm_id = f and m.role = 'admin' and m.active for update;
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = f and m.role = 'admin' and m.active and m.user_id <> old.user_id
  ) then
    raise exception 'A firm needs at least one admin. Make someone else an admin first.'
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger memberships_keep_an_admin
  before update or delete on public.memberships
  for each row execute function private.keep_an_admin();

-- 6. The owner console's functions. Each checks the owner list first.
create function private.require_app_owner()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_app_owner() then
    raise exception 'Only the app owner can do this' using errcode = 'insufficient_privilege';
  end if;
  return auth.uid();
end;
$$;
revoke execute on function private.require_app_owner() from public, anon;
grant execute on function private.require_app_owner() to authenticated;

-- An admin invitation for a firm (its first admin, or a new one if theirs left).
create function private.owner_invite(p_owner uuid, p_firm uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e text := lower(trim(p_email));
begin
  if e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(e) > 254 then
    raise exception 'That email doesn''t look right' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.invitations i
    where i.firm_id = p_firm and i.email = e and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  ) then
    raise exception 'That email already has an open invitation' using errcode = 'unique_violation';
  end if;
  insert into public.invitations (firm_id, email, role, invited_by) values (p_firm, e, 'admin', p_owner);
  insert into public.app_owner_log (owner_id, action, firm_id, detail)
  values (p_owner, 'invite admin', p_firm, 'Invited an admin (' || e || ')');
end;
$$;
revoke execute on function private.owner_invite(uuid, uuid, text) from public, anon, authenticated;

create function public.owner_create_firm(p_name text, p_admin_email text, p_status text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_app_owner();
  n text := trim(p_name);
  f uuid;
begin
  if length(n) not between 1 and 120 then
    raise exception 'Firm name: 1 to 120 characters' using errcode = 'check_violation';
  end if;
  if p_status not in ('pilot', 'active', 'test') then
    raise exception 'A new firm starts as pilot, active or test' using errcode = 'check_violation';
  end if;
  insert into public.firms (name, status) values (n, p_status) returning id into f;
  insert into public.app_owner_log (owner_id, action, firm_id, detail)
  values (me, 'create firm', f, 'Created the firm, status ' || p_status);
  perform private.owner_invite(me, f, p_admin_email);
  return f;
end;
$$;
revoke execute on function public.owner_create_firm(text, text, text) from public, anon;
grant execute on function public.owner_create_firm(text, text, text) to authenticated;

create function public.owner_invite_admin(p_firm uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_app_owner();
begin
  if not exists (select 1 from public.firms where id = p_firm) then
    raise exception 'No such firm' using errcode = 'no_data_found';
  end if;
  perform private.owner_invite(me, p_firm, p_email);
end;
$$;
revoke execute on function public.owner_invite_admin(uuid, text) from public, anon;
grant execute on function public.owner_invite_admin(uuid, text) to authenticated;

create function public.owner_set_firm_status(p_firm uuid, p_status text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_app_owner();
  was text;
begin
  if length(trim(coalesce(p_reason, ''))) not between 1 and 200 then
    raise exception 'Say why (1 to 200 characters)' using errcode = 'check_violation';
  end if;
  select status into was from public.firms where id = p_firm for update;
  if was is null then
    raise exception 'No such firm' using errcode = 'no_data_found';
  end if;
  update public.firms set status = p_status, status_changed_at = now() where id = p_firm;
  insert into public.app_owner_log (owner_id, action, firm_id, detail)
  values (me, 'set status', p_firm, was || ' to ' || p_status || ': ' || trim(p_reason));
end;
$$;
revoke execute on function public.owner_set_firm_status(uuid, text, text) from public, anon;
grant execute on function public.owner_set_firm_status(uuid, text, text) to authenticated;

-- Every firm, as counts and done / not done. No names, jobs, clients or reports.
create function public.owner_firms()
returns table (
  firm_id uuid,
  name text,
  status text,
  created_at timestamptz,
  admins integer,
  reviewers integer,
  techs integer,
  open_admin_invites integer,
  waiting_admin_email text,
  waiting_admin_expires timestamptz,
  has_wording boolean,
  has_minimums boolean,
  has_signer boolean,
  visits_30d integer,
  signed_logs_30d integer,
  failed_saves_30d integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_owner();
  return query
  select
    f.id,
    f.name,
    f.status,
    f.created_at,
    (select count(*)::int from public.memberships m where m.firm_id = f.id and m.active and m.role = 'admin'),
    (select count(*)::int from public.memberships m where m.firm_id = f.id and m.active and m.role = 'reviewer'),
    (select count(*)::int from public.memberships m where m.firm_id = f.id and m.active and m.role = 'tech'),
    (select count(*)::int from public.invitations i
      where i.firm_id = f.id and i.role = 'admin' and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()),
    -- The email only while the firm has no admin yet and one is invited.
    case when not exists (select 1 from public.memberships m where m.firm_id = f.id and m.active and m.role = 'admin') then
      (select i.email from public.invitations i
        where i.firm_id = f.id and i.role = 'admin' and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
        order by i.created_at desc limit 1)
    end,
    case when not exists (select 1 from public.memberships m where m.firm_id = f.id and m.active and m.role = 'admin') then
      (select i.expires_at from public.invitations i
        where i.firm_id = f.id and i.role = 'admin' and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
        order by i.created_at desc limit 1)
    end,
    exists (select 1 from public.firm_report_wording w where w.firm_id = f.id),
    exists (select 1 from public.sample_minimums s where s.firm_id = f.id),
    exists (
      select 1 from public.memberships m
      join public.profiles p on p.id = m.user_id
      where m.firm_id = f.id and m.active and m.role in ('admin', 'reviewer')
        and p.full_name is not null and exists (select 1 from public.user_signatures s where s.user_id = m.user_id)
    ),
    (select count(*)::int from public.visits v where v.firm_id = f.id and v.checked_in_at > now() - interval '30 days'),
    (select count(*)::int from public.report_signoffs r where r.firm_id = f.id and r.signed_at > now() - interval '30 days'),
    (select count(*)::int from public.save_attempts a where a.firm_id = f.id and not a.ok and a.tried_at > now() - interval '30 days')
  from public.firms f
  order by f.created_at;
end;
$$;
revoke execute on function public.owner_firms() from public, anon;
grant execute on function public.owner_firms() to authenticated;

-- The owner log, newest first (the last 100).
create function public.owner_log()
returns table (at timestamptz, action text, firm_name text, detail text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_app_owner();
  return query
  select l.at, l.action, f.name, l.detail
  from public.app_owner_log l join public.firms f on f.id = l.firm_id
  order by l.at desc
  limit 100;
end;
$$;
revoke execute on function public.owner_log() from public, anon;
grant execute on function public.owner_log() to authenticated;
