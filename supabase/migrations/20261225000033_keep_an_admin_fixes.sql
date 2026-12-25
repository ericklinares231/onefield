-- Fixes to the owner console migration (20261225000032), from the branch's code review
-- and security review:
-- 1. A firm's admin could change their own firm's status (or its status date) through
--    the API, unlogged: signed-in people may now change only a firm's name. The owner's
--    status function is unaffected (it runs with its own rights).
-- 2. The "a firm keeps an admin" guard could be dodged by moving an admin's membership
--    to another firm: signed-in people may now change only a membership's role and
--    whether it's active.
-- 3. The guard blocked deleting a whole account or firm (they cascade to memberships)
--    when that person was the last admin: a delete is now let through when the person's
--    profile or the firm itself is being deleted. A direct removal is still refused.
-- 4. Two admins demoting each other at the same moment could deadlock on each other's
--    rows: the guard now locks the firm's row, so the second change waits, then gets the
--    plain refusal.

revoke update on public.firms from authenticated;
grant update (name) on public.firms to authenticated;

revoke update on public.memberships from authenticated;
grant update (role, active) on public.memberships to authenticated;

create or replace function private.keep_an_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (old.role = 'admin' and old.active) then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'admin' and new.active and new.firm_id = old.firm_id then
    return new;
  end if;
  -- A whole account or firm being deleted (the cascade runs after its row is gone).
  if tg_op = 'DELETE' and (
    not exists (select 1 from public.profiles p where p.id = old.user_id)
    or not exists (select 1 from public.firms f where f.id = old.firm_id)
  ) then
    return old;
  end if;
  -- One change at a time per firm.
  perform 1 from public.firms f where f.id = old.firm_id for update;
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = old.firm_id and m.role = 'admin' and m.active and m.user_id <> old.user_id
  ) then
    raise exception 'A firm needs at least one admin. Make someone else an admin first.'
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
