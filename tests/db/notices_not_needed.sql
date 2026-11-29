-- Notices "not needed": the office can set and clear it with a reason; a blank
-- reason is refused; a tech can't set it. Runs in a transaction, rolls back.
--
-- Cast (all invented):
--   Office A   reviewer at Firm A
--   Tech A     tech at Firm A

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.a@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech');
set local role authenticated;

-- Office creates the job (jobs record who created them), sets it, then clears it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.jobs (id, firm_id, job_type, client_name, address, state) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'VA');
update public.jobs set notices_not_needed = 'Residential' where id = '00000000-0000-0000-0000-0000000000b1';
do $$ begin
  if (select notices_not_needed from public.jobs where id = '00000000-0000-0000-0000-0000000000b1') is distinct from 'Residential' then
    raise exception 'office could not mark notices not needed';
  end if;
  if (select notices_decided_by from public.jobs where id = '00000000-0000-0000-0000-0000000000b1') is distinct from '00000000-0000-0000-0000-0000000000a1'::uuid
     or (select notices_decided_at from public.jobs where id = '00000000-0000-0000-0000-0000000000b1') is null then
    raise exception 'who/when was not recorded';
  end if;
end $$;

-- Who/when can't be written directly.
do $$ begin
  begin
    update public.jobs set notices_decided_by = null where id = '00000000-0000-0000-0000-0000000000b1';
    raise exception 'who/when could be written directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A blank reason is refused.
do $$ begin
  begin
    update public.jobs set notices_not_needed = '   ' where id = '00000000-0000-0000-0000-0000000000b1';
    raise exception 'a blank reason was accepted';
  exception when check_violation then null;
  end;
end $$;

update public.jobs set notices_not_needed = null where id = '00000000-0000-0000-0000-0000000000b1';

-- A tech can't change it (the update reaches no rows).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
update public.jobs set notices_not_needed = 'Residential' where id = '00000000-0000-0000-0000-0000000000b1';
reset role;
do $$ begin
  if (select notices_not_needed from public.jobs where id = '00000000-0000-0000-0000-0000000000b1') is not null then
    raise exception 'a tech marked notices not needed';
  end if;
end $$;

select 'notices_not_needed: all checks passed' as result;
rollback;
