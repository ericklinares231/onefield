-- Owner console (migration 20261225000032). The app owner creates a firm and invites
-- its first admin; nobody else can; the owner sees counts, never the firm's data;
-- invitations expire; a firm keeps an admin; the owner log is add-only.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Owner O, Admin A (Firm A), New admin N, Tech T.

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000e0', 'owner.o@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a5', 'new.admin@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now());
insert into public.app_owners (user_id) values ('00000000-0000-0000-0000-0000000000e0');
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0');

set local role authenticated;

-- 1. A firm admin is not the owner: refused everywhere, and can't read the owner list.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  if public.am_i_app_owner() then raise exception 'FAIL 1a: an admin counts as the owner'; end if;
  begin
    perform public.owner_create_firm('Sneaky (test)', 'x@example.test', 'active');
    raise exception 'FAIL 1b: a non-owner created a firm';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.owner_firms();
    raise exception 'FAIL 1c: a non-owner listed the firms';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.owner_set_firm_status('00000000-0000-0000-0000-00000000f00a', 'suspended', 'test');
    raise exception 'FAIL 1d: a non-owner changed a status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.app_owners;
    raise exception 'FAIL 1e: the owner list is readable';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.app_owners (user_id) values ('00000000-0000-0000-0000-0000000000a0');
    raise exception 'FAIL 1f: an admin added themselves as owner';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. The owner creates a firm: the firm, its admin invitation and two log lines.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e0","role":"authenticated"}', true);
do $$
declare f uuid; r record;
begin
  if not public.am_i_app_owner() then raise exception 'FAIL 2a: the owner isn''t recognised'; end if;
  f := public.owner_create_firm('  Firm N (test) ', 'New.Admin@Example.test', 'pilot');
  select * into r from public.owner_firms() o where o.firm_id = f;
  if r.name <> 'Firm N (test)' or r.status <> 'pilot' then raise exception 'FAIL 2b: wrong firm row'; end if;
  if r.admins <> 0 or r.open_admin_invites <> 1 or r.waiting_admin_email <> 'new.admin@example.test' then raise exception 'FAIL 2c: the waiting admin isn''t shown'; end if;
  if (select count(*) from public.owner_log() l where l.firm_name = 'Firm N (test)') <> 2 then raise exception 'FAIL 2d: owner log lines missing'; end if;
  begin
    perform public.owner_invite_admin(f, 'new.admin@example.test');
    raise exception 'FAIL 2e: a second open invitation for the same email';
  exception when unique_violation then null;
  end;
  begin
    perform public.owner_create_firm('Bad (test)', 'not an email', 'active');
    raise exception 'FAIL 2f: a bad email was accepted';
  exception when check_violation then null;
  end;
  begin
    perform public.owner_create_firm('Bad (test)', 'b@example.test', 'suspended');
    raise exception 'FAIL 2g: a new firm started suspended';
  exception when check_violation then null;
  end;
end $$;

-- 3. The owner sees counts, not data: no firm's jobs, members or invitations directly.
do $$
begin
  if exists (select 1 from public.jobs) then raise exception 'FAIL 3a: the owner sees jobs'; end if;
  if exists (select 1 from public.memberships) then raise exception 'FAIL 3b: the owner sees members'; end if;
  if exists (select 1 from public.invitations) then raise exception 'FAIL 3c: the owner sees invitations'; end if;
  if private.has_role('00000000-0000-0000-0000-00000000f00a', array['admin', 'reviewer', 'tech']) then raise exception 'FAIL 3d: the owner has a firm role'; end if;
  if (select o.techs from public.owner_firms() o where o.firm_id = '00000000-0000-0000-0000-00000000f00a') <> 1 then raise exception 'FAIL 3e: wrong count'; end if;
  if (select o.waiting_admin_email from public.owner_firms() o where o.firm_id = '00000000-0000-0000-0000-00000000f00a') is not null then raise exception 'FAIL 3f: an email shown for a firm that has an admin'; end if;
end $$;

-- 4. The invited admin signs in and joins; the email is no longer shown.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
do $$ begin
  if public.claim_my_invitations() <> 1 then raise exception 'FAIL 4a: the invitation wasn''t accepted'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e0","role":"authenticated"}', true);
do $$ declare r record; begin
  select * into r from public.owner_firms() o where o.name = 'Firm N (test)';
  if r.admins <> 1 or r.waiting_admin_email is not null then raise exception 'FAIL 4b: the new admin isn''t counted'; end if;
end $$;

-- 5. An expired invitation can't be claimed, and doesn't block a new one.
reset role;
insert into public.invitations (firm_id, email, role, invited_by, expires_at)
values ('00000000-0000-0000-0000-00000000f00a', 'late@example.test', 'tech', '00000000-0000-0000-0000-0000000000a0', now() - interval '1 minute');
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a7', 'late@example.test', 'authenticated', 'authenticated', now());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}', true);
do $$ begin
  if public.claim_my_invitations() <> 0 then raise exception 'FAIL 5a: an expired invitation was accepted'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
insert into public.invitations (firm_id, email, role, invited_by)
values ('00000000-0000-0000-0000-00000000f00a', 'late@example.test', 'tech', '00000000-0000-0000-0000-0000000000a0');
-- An invitation asking to last longer is cut back to 7 days.
insert into public.invitations (firm_id, email, role, invited_by, expires_at)
values ('00000000-0000-0000-0000-00000000f00a', 'forever@example.test', 'tech', '00000000-0000-0000-0000-0000000000a0', '2099-01-01');
reset role;
do $$ begin
  if (select expires_at from public.invitations where email = 'forever@example.test') > now() + interval '7 days' then raise exception 'FAIL 5c: an invitation lasts longer than 7 days'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}', true);
do $$ begin
  if public.claim_my_invitations() <> 1 then raise exception 'FAIL 5b: the new invitation wasn''t accepted'; end if;
end $$;

-- 6. A firm keeps an admin: the only admin can't be removed or made a tech, even directly.
reset role;
do $$
begin
  begin
    update public.memberships set active = false where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0';
    raise exception 'FAIL 6a: the only admin was removed';
  exception when check_violation then null;
  end;
  begin
    update public.memberships set role = 'tech' where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0';
    raise exception 'FAIL 6b: the only admin was made a tech';
  exception when check_violation then null;
  end;
  begin
    delete from public.memberships where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0';
    raise exception 'FAIL 6c: the only admin was deleted';
  exception when check_violation then null;
  end;
  -- With a second admin, either one can be removed.
  update public.memberships set role = 'admin' where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a2';
  update public.memberships set active = false where firm_id = '00000000-0000-0000-0000-00000000f00a' and user_id = '00000000-0000-0000-0000-0000000000a0';
  if (select count(*) from public.memberships where firm_id = '00000000-0000-0000-0000-00000000f00a' and role = 'admin' and active) <> 1 then
    raise exception 'FAIL 6d: a second admin didn''t allow the change';
  end if;
end $$;

-- 7. The owner log is add-only, even for the database owner.
do $$
begin
  begin
    update public.app_owner_log set detail = 'changed';
    raise exception 'FAIL 7a: the owner log was edited';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    delete from public.app_owner_log;
    raise exception 'FAIL 7b: the owner log was deleted';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

-- 8. Status changes need a reason and are logged.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e0","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.owner_set_firm_status('00000000-0000-0000-0000-00000000f00a', 'suspended', '  ');
    raise exception 'FAIL 8a: a status change without a reason';
  exception when check_violation then null;
  end;
  perform public.owner_set_firm_status('00000000-0000-0000-0000-00000000f00a', 'suspended', 'Unpaid (test)');
  if (select o.status from public.owner_firms() o where o.firm_id = '00000000-0000-0000-0000-00000000f00a') <> 'suspended' then raise exception 'FAIL 8b: status not changed'; end if;
  if not exists (select 1 from public.owner_log() l where l.detail = 'active to suspended: Unpaid (test)') then raise exception 'FAIL 8c: status change not logged'; end if;
end $$;

reset role;
select 'owner console: all checks passed' as result;

rollback;
