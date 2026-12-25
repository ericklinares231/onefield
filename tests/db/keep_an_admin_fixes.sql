-- Fixes to the owner console (migration 20261225000033): an admin can rename their firm
-- but not change its status; a membership can't be moved to another firm; the last
-- admin can't be deleted directly, but deleting a whole account still works.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Admin A (Firms A and B), Tech T.

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name, status) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)', 'suspended'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)', 'active');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000a2', 'admin');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  -- 1. Their own firm's status: refused. Its name: fine.
  begin
    update public.firms set status = 'active' where id = '00000000-0000-0000-0000-00000000f00a';
    raise exception 'FAIL 1a: an admin changed their firm''s status';
  exception when insufficient_privilege then null;
  end;
  update public.firms set name = 'Firm A renamed (test)' where id = '00000000-0000-0000-0000-00000000f00a';
  if not exists (select 1 from public.firms where name = 'Firm A renamed (test)') then raise exception 'FAIL 1b: rename refused'; end if;
  -- 2. A membership can't be moved to another firm.
  begin
    update public.memberships set firm_id = '00000000-0000-0000-0000-00000000f00b'
    where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0';
    raise exception 'FAIL 2: a membership was moved to another firm';
  exception when insufficient_privilege then null;
  end;
  -- 3. The only admin can't be deleted directly.
  begin
    delete from public.memberships where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0';
    if exists (select 1 from public.memberships where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0') then
      null; -- the delete policy refused it quietly: still fine
    else
      raise exception 'FAIL 3: the only admin was deleted';
    end if;
  exception when check_violation then null;
  end;
end $$;

-- 4. Deleting a whole account still works when they are a firm's last admin.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a2';
do $$ begin
  if exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a2') then raise exception 'FAIL 4: the account''s membership stayed'; end if;
end $$;

-- 5. Still refused for the database owner too: the last admin removed directly.
do $$
begin
  begin
    delete from public.memberships where firm_id = '00000000-0000-0000-0000-00000000f00a';
    raise exception 'FAIL 5: the last admin was deleted directly';
  exception when check_violation then null;
  end;
end $$;

select 'keep an admin fixes: all checks passed' as result;

rollback;
