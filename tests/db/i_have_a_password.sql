-- "Have I set a password?" (migrations 20261225000035 and 36): only about the signed-in
-- person, yes or no; a stored random password doesn't count; signed-out callers can't ask.
-- Runs inside a transaction and rolls back. Cast (invented): Tech T, Tech P.

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at, encrypted_password) values
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now(), extensions.crypt('random-unknown', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000000a4', 'tech.p@example.test', 'authenticated', 'authenticated', now(), extensions.crypt('random-unknown', extensions.gen_salt('bf')));

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if public.i_have_a_password() then raise exception 'FAIL 1: a stored random password counted'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
select public.mark_my_password_set();
do $$ begin
  if not public.i_have_a_password() then raise exception 'FAIL 2: a password set on the app''s screen wasn''t seen'; end if;
end $$;
-- Tech P marking it doesn't mark Tech T.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if public.i_have_a_password() then raise exception 'FAIL 3: one person''s mark reached another'; end if;
end $$;

reset role;
set local role anon;
do $$ begin
  begin
    perform public.i_have_a_password();
    raise exception 'FAIL 4: a signed-out caller could ask';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'i have a password: all checks passed' as result;
rollback;
