-- Cancelled jobs (migration 20261226000037): cancelling needs a reason; who and when are
-- stamped by the database; a cancelled job takes no new visit; restoring clears it.
-- Runs inside a transaction and rolls back. Cast (invented): Admin A, Tech T.

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by, status) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0', 'active');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  -- 1. No reason: refused.
  begin
    update public.jobs set status = 'cancelled' where id = '00000000-0000-0000-0000-0000000010b1';
    raise exception 'FAIL 1: cancelled without a reason';
  exception when check_violation then null;
  end;
  -- 2. With a reason; who and when stamped (a typed date is ignored).
  update public.jobs set status = 'cancelled', cancel_reason = 'Client called off the project (test)' where id = '00000000-0000-0000-0000-0000000010b1';
  if (select cancelled_by from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') <> '00000000-0000-0000-0000-0000000000a0' then raise exception 'FAIL 2a: who not stamped'; end if;
  if (select cancelled_at from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') is null then raise exception 'FAIL 2b: when not stamped'; end if;
  begin
    update public.jobs set cancelled_at = '2020-01-01' where id = '00000000-0000-0000-0000-0000000010b1';
    raise exception 'FAIL 2c: the date could be typed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 3. The tech can't check in on the cancelled job.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if private.can_work_job('00000000-0000-0000-0000-0000000010b1') then raise exception 'FAIL 3: a cancelled job takes field work'; end if;
end $$;

-- 4. Restore: back to active, reason and stamps cleared, field work allowed again.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
update public.jobs set status = 'active', cancel_reason = null where id = '00000000-0000-0000-0000-0000000010b1';
do $$ begin
  if (select cancelled_at is not null or cancelled_by is not null from public.jobs where id = '00000000-0000-0000-0000-0000000010b1') then raise exception 'FAIL 4a: stamps kept after restore'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if not private.can_work_job('00000000-0000-0000-0000-0000000010b1') then raise exception 'FAIL 4b: a restored job takes no field work'; end if;
end $$;

reset role;
select 'job cancelled: all checks passed' as result;
rollback;
