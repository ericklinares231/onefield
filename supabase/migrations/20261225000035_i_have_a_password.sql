-- Passwords (owner, 2026-12-25): after someone signs in with an email link, the app
-- asks whether they have a password yet, and if not, offers to create one. This
-- answers yes or no about the signed-in person only; the password itself is never
-- read. Passwords are stored and checked by Supabase Auth, never by the app.

create function public.i_have_a_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.encrypted_password is not null and u.encrypted_password <> ''
     from auth.users u where u.id = (select auth.uid())),
    false
  );
$$;
revoke execute on function public.i_have_a_password() from public, anon;
grant execute on function public.i_have_a_password() to authenticated;
