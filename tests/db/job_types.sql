-- Job types test: the two final clearance types save, an unknown type is
-- refused. Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A   reviewer at Firm A

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

insert into public.jobs (firm_id, job_type, client_name, address, state) values
  ('00000000-0000-0000-0000-00000000f00a', 'asbestos_clearance_va', 'Client One', '1 Test St', 'VA'),
  ('00000000-0000-0000-0000-00000000f00a', 'asbestos_clearance_md', 'Client Two', '2 Test St', 'MD');

do $$
begin
  if (select count(*) from public.jobs where job_type like 'asbestos_clearance_%') <> 2 then
    raise exception 'FAIL 1: both final clearance types should save';
  end if;
  begin
    insert into public.jobs (firm_id, job_type, client_name, address, state) values
      ('00000000-0000-0000-0000-00000000f00a', 'asbestos_clearance', 'Client Three', '3 Test St', 'VA');
    raise exception 'FAIL 2: an unknown job type was saved';
  exception when check_violation then
    null;
  end;
end $$;

select 'job_types: all checks passed' as result;

rollback;
