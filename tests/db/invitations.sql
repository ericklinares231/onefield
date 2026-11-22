-- Invitations test: only admins invite, only the invited email can accept,
-- and one firm never sees another firm's invitations.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Admin A   admin of Firm A
--   Tech A    tech at Firm A (not an admin)
--   Admin B   admin of Firm B
--   New Tech  not in any firm yet; invited to Firm A as a tech
--   Stranger  not invited anywhere

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'new.tech@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000d1', 'stranger@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

set local role authenticated;

-- 1. Admin A invites New Tech to Firm A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.invitations (firm_id, email, role)
values ('00000000-0000-0000-0000-00000000f00a', 'new.tech@example.test', 'tech');

do $$
begin
  if (select count(*) from public.invitations) <> 1 then
    raise exception 'FAIL 1: Admin A should see the invitation they created';
  end if;
  -- A second open invitation to the same email in the same firm is refused.
  begin
    insert into public.invitations (firm_id, email, role)
    values ('00000000-0000-0000-0000-00000000f00a', 'new.tech@example.test', 'reviewer');
    raise exception 'FAIL 1b: duplicate open invitation was allowed';
  exception when unique_violation then
    null;
  end;
  -- Emails must be stored lower-case.
  begin
    insert into public.invitations (firm_id, email, role)
    values ('00000000-0000-0000-0000-00000000f00a', 'Someone@Example.test', 'tech');
    raise exception 'FAIL 1c: a mixed-case email was stored';
  exception when check_violation then
    null;
  end;
end $$;

-- 2. Tech A (not an admin) cannot invite or see invitations.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.invitations) <> 0 then
    raise exception 'FAIL 2a: a tech can see invitations';
  end if;
  begin
    insert into public.invitations (firm_id, email, role)
    values ('00000000-0000-0000-0000-00000000f00a', 'friend@example.test', 'admin');
    raise exception 'FAIL 2b: a tech created an invitation';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 3. Admin B cannot see Firm A's invitations or invite people into Firm A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.invitations) <> 0 then
    raise exception 'FAIL 3a: Admin B can see Firm A invitations';
  end if;
  begin
    insert into public.invitations (firm_id, email, role)
    values ('00000000-0000-0000-0000-00000000f00a', 'admin.b@example.test', 'admin');
    raise exception 'FAIL 3b: Admin B invited themselves into Firm A';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 4. The Stranger claims nothing and gets into no firm.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
do $$
begin
  if public.claim_my_invitations() <> 0 then
    raise exception 'FAIL 4a: the stranger accepted an invitation';
  end if;
  if (select count(*) from public.firms) <> 0 then
    raise exception 'FAIL 4b: the stranger can see a firm';
  end if;
end $$;

-- 5. New Tech signs in, claims the invitation and joins Firm A as a tech.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
do $$
begin
  if public.claim_my_invitations() <> 1 then
    raise exception 'FAIL 5a: New Tech should accept exactly 1 invitation';
  end if;
  if not exists (select 1 from public.memberships
                 where firm_id = '00000000-0000-0000-0000-00000000f00a'
                   and user_id = '00000000-0000-0000-0000-0000000000c1'
                   and role = 'tech' and active) then
    raise exception 'FAIL 5b: New Tech is not an active tech at Firm A';
  end if;
  if (select count(*) from public.firms) <> 1 then
    raise exception 'FAIL 5c: New Tech should see exactly Firm A';
  end if;
  -- Claiming again does nothing.
  if public.claim_my_invitations() <> 0 then
    raise exception 'FAIL 5d: an invitation was accepted twice';
  end if;
end $$;

-- 6. A cancelled invitation cannot be accepted.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.invitations (firm_id, email, role)
values ('00000000-0000-0000-0000-00000000f00a', 'stranger@example.test', 'reviewer');
update public.invitations set revoked_at = now() where email = 'stranger@example.test';
do $$
begin
  -- Admins can cancel but cannot rewrite who was invited.
  begin
    update public.invitations set email = 'other@example.test' where email = 'stranger@example.test';
    raise exception 'FAIL 6a: an admin rewrote an invitation''s email';
  exception when insufficient_privilege then
    null;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
do $$
begin
  if public.claim_my_invitations() <> 0 then
    raise exception 'FAIL 6b: a cancelled invitation was accepted';
  end if;
end $$;

-- 7. Signed-out visitors cannot read invitations or claim anything.
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.invitations;
    raise exception 'FAIL 7a: a signed-out visitor can read invitations';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.claim_my_invitations();
    raise exception 'FAIL 7b: a signed-out visitor can call claim_my_invitations';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select 'PASS: all invitation checks passed' as result;

rollback;
