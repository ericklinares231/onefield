-- Firms, people and who belongs to which firm.
--
-- A person has one login (one profile) and can belong to several firms, each
-- with a role. Row-level security (RLS) makes sure a person only ever sees
-- firms they belong to, and the people in those firms.

-- Helper functions live in a schema the public API does not expose.
create schema if not exists private;

-- FIRMS: one row per consulting firm (a paying customer).
create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

-- PROFILES: one row per person who can sign in. Created automatically the
-- first time someone signs in (see the trigger at the bottom).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  created_at timestamptz not null default now()
);

-- MEMBERSHIPS: which person belongs to which firm, and as what.
create table public.memberships (
  firm_id uuid not null references public.firms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('admin', 'reviewer', 'tech')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (firm_id, user_id)
);

create index memberships_user_id_idx on public.memberships (user_id);

-- Is the signed-in person an active member of this firm?
-- "security definer" lets the check read memberships without tripping the
-- memberships table's own RLS (which would loop).
create function private.is_member(target_firm uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.firm_id = target_firm
      and m.user_id = (select auth.uid())
      and m.active
  );
$$;

-- Does the signed-in person hold one of these roles in this firm?
create function private.has_role(target_firm uuid, roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.firm_id = target_firm
      and m.user_id = (select auth.uid())
      and m.active
      and m.role = any (roles)
  );
$$;

-- Do the signed-in person and another person share an active firm?
create function private.shares_firm(other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.firm_id = mine.firm_id
    where mine.user_id = (select auth.uid())
      and mine.active
      and theirs.user_id = other_user
      and theirs.active
  );
$$;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- RLS on every table. With RLS on and no matching policy, nothing is visible.
alter table public.firms enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;

-- Nobody who isn't signed in gets anything.
revoke all on public.firms, public.profiles, public.memberships from anon;

-- Firms: members can see their firm; only the firm's admins can rename it.
-- New firms are created by OneField staff for now, not from the app.
create policy "members can view their firm"
  on public.firms for select to authenticated
  using ((select private.is_member(id)));

create policy "admins can update their firm"
  on public.firms for update to authenticated
  using ((select private.has_role(id, array['admin'])))
  with check ((select private.has_role(id, array['admin'])));

-- Profiles: you can see yourself and the people in your firms.
create policy "view own profile and firm colleagues"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.shares_firm(id)));

-- You can change your own name, nothing else.
create policy "update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Memberships: you can see your own memberships and those of your firms.
create policy "view memberships in my firms"
  on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_member(firm_id)));

-- Only a firm's admins can add, change or remove members of that firm.
create policy "admins add members"
  on public.memberships for insert to authenticated
  with check ((select private.has_role(firm_id, array['admin'])));

create policy "admins change members"
  on public.memberships for update to authenticated
  using ((select private.has_role(firm_id, array['admin'])))
  with check ((select private.has_role(firm_id, array['admin'])));

create policy "admins remove members"
  on public.memberships for delete to authenticated
  using ((select private.has_role(firm_id, array['admin'])));

-- Create a profile automatically when someone signs in for the first time.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null then
    raise exception 'A new user has no email address';
  end if;
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
