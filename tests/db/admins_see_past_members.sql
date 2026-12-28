-- Admins see past members' profiles (migration 20261228000039): a firm's active admin
-- sees a removed member's name and email; the firm's reviewer and tech don't; another
-- firm's admin doesn't; the removed person still sees nobody in the firm; a removed
-- admin sees nothing either; an admin can't add a member directly (only by invitation).
-- Runs inside a transaction and rolls back.
-- Cast (all invented): Admin A, Reviewer R, Tech T, Former F (removed), Admin B (Firm B), Former admin X.

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a1', 'reviewer.r@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'former.f@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b0', 'admin.b@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a5', 'former.x@example.test', 'authenticated', 'authenticated', now());
update public.profiles set full_name = 'Former F' where id = '00000000-0000-0000-0000-0000000000a3';
insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');
insert into public.memberships (firm_id, user_id, role, active) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin', true),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer', true),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech', true),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech', false),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a5', 'admin', false),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b0', 'admin', true);

set local role authenticated;

-- 1. Admin A sees Former F's name and email.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000a3' and full_name = 'Former F' and email = 'former.f@example.test')
    then raise exception 'FAIL 1: the admin can''t see a removed member''s profile'; end if;
  -- And still sees the active colleagues.
  if (select count(*) from public.profiles where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2')) <> 2
    then raise exception 'FAIL 1b: the admin lost sight of active colleagues'; end if;
  -- But not Firm B's admin.
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000b0') then raise exception 'FAIL 1c: the admin sees another firm''s person'; end if;
end $$;

-- 2. The reviewer and the tech don't see Former F.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000a3') then raise exception 'FAIL 2a: a reviewer sees a removed member'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000a3') then raise exception 'FAIL 2b: a tech sees a removed member'; end if;
end $$;

-- 3. Firm B's admin doesn't see Former F (never in Firm B).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000a3') then raise exception 'FAIL 3: another firm''s admin sees a removed member'; end if;
end $$;

-- 4. Former F sees only themself (no one in the firm they were removed from).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL 4: a removed member sees the firm''s people'; end if;
end $$;

-- 5. A removed admin (Former admin X) gets no admin sight: only themself.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL 5: a removed admin still sees the firm''s people'; end if;
end $$;

-- 6. The admin can still only change their own profile (no new write rights).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
update public.profiles set full_name = 'Changed' where id = '00000000-0000-0000-0000-0000000000a3';
reset role;
do $$ begin
  if (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a3') <> 'Former F' then raise exception 'FAIL 6: the admin changed a past member''s name'; end if;
end $$;

-- 7. An admin can't add someone to their firm directly (only by invitation), so they
-- can't make a stranger a "past member" to read their profile.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$ begin
  begin
    insert into public.memberships (firm_id, user_id, role, active)
    values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000b0', 'tech', false);
    raise exception 'FAIL 7a: an admin added a stranger as a member';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000b0') then raise exception 'FAIL 7b: the admin sees the stranger'; end if;
end $$;
reset role;

-- 8. Invitations still make members (claim_my_invitations runs with its own rights).
insert into auth.users (id, email, aud, role, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000c0', 'new.n@example.test', 'authenticated', 'authenticated', now());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.invitations (firm_id, email, role) values ('00000000-0000-0000-0000-00000000f00a', 'new.n@example.test', 'tech');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c0","role":"authenticated","email":"new.n@example.test"}', true);
select public.claim_my_invitations();
reset role;
do $$ begin
  if not exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-0000000000c0' and firm_id = '00000000-0000-0000-0000-00000000f00a' and active)
    then raise exception 'FAIL 8: an invitation no longer makes a member'; end if;
end $$;

select 'admins_see_past_members: 8 of 8 passed' as result;
rollback;
