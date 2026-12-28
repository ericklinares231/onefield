-- A firm's admins can see the name and email (the profile) of anyone who was ever a
-- member of their firm, removed people included, so the Team page shows who a removed
-- person is and can add them back (owner, 2026-12-27). Only admins, and only people
-- with a membership in a firm where the caller is an active admin. Nothing else about
-- a removed person opens up, and a removed person still sees nothing of the firm.
--
-- Members join only by invitation (claim_my_invitations) or the owner console, both
-- database functions with their own rights. The old rule letting an admin insert a
-- membership row directly is dropped: with it, an admin who knew someone's account id
-- could add them as a removed member and read their profile (security check, 2026-12-27).

drop policy "admins add members" on public.memberships;

create function private.is_admin_of_firm_with(other_user uuid)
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
      and mine.role = 'admin'
      and theirs.user_id = other_user
  );
$$;

revoke execute on function private.is_admin_of_firm_with(uuid) from public, anon;
grant execute on function private.is_admin_of_firm_with(uuid) to authenticated;

drop policy "view own profile and firm colleagues" on public.profiles;
create policy "view own profile, firm colleagues, and past members (admins)"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.shares_firm(id))
    or (select private.is_admin_of_firm_with(id))
  );
