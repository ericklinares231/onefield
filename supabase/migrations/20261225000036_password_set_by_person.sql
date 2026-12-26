-- Passwords, fixed (found in the browser test, 2026-12-25): Supabase keeps a random
-- password on some accounts the person never chose (created by a sign-in link or by
-- the test setup), so "is a password stored" can't tell whether someone has one they
-- know. The app now records when a person sets their password on its own screen, and
-- asks that instead.

alter table public.profiles add column password_set_at timestamptz;

-- Called by the app right after Supabase accepted the person's new password. Only
-- marks the caller's own profile; marking it without a password only skips the offer.
create function public.mark_my_password_set()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set password_set_at = now() where id = (select auth.uid());
$$;
revoke execute on function public.mark_my_password_set() from public, anon;
grant execute on function public.mark_my_password_set() to authenticated;

create or replace function public.i_have_a_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.password_set_at is not null from public.profiles p where p.id = (select auth.uid())), false);
$$;
revoke execute on function public.i_have_a_password() from public, anon;
grant execute on function public.i_have_a_password() to authenticated;
