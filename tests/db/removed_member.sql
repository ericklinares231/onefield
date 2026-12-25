-- A removed tech loses access (migration 20261214000030). While active, a tech sees
-- their own visit, its notes and its signed daily log, and can add a note to their
-- open visit; once the office removes them, they see none of it and can't add to it.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Admin A, Tech T (the visit).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0');
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a2', now() - interval '1 hour');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
-- 1. Active: a note on their own open visit, and they see the visit and the note.
insert into public.visit_log (firm_id, job_id, visit_id, kind, body, at, created_by)
values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'note', 'Crew on site.', now(), '00000000-0000-0000-0000-0000000000a2');
do $$ begin
  if (select count(*) from public.visits) <> 1 or (select count(*) from public.visit_log) <> 1 then raise exception 'FAIL 1: an active tech can''t see their own visit'; end if;
end $$;

-- 2. The office removes them.
reset role;
update public.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000000a2';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.visits) then raise exception 'FAIL 2a: a removed tech still sees their visit'; end if;
  if exists (select 1 from public.visit_log) then raise exception 'FAIL 2b: a removed tech still sees their notes'; end if;
  if exists (select 1 from public.job_assignments) then raise exception 'FAIL 2c: a removed tech still sees their assignment'; end if;
  if private.is_my_open_visit('00000000-0000-0000-0000-00000000a151') then raise exception 'FAIL 2d: the visit is still theirs to add to'; end if;
  begin
    insert into public.visit_log (firm_id, job_id, visit_id, kind, body, at, created_by)
    values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151', 'note', 'Late note.', now(), '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 2e: a removed tech added a note';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 3. The admin still sees everything.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.visit_log) <> 1 then raise exception 'FAIL 3: the office lost the note'; end if;
end $$;

reset role;
select 'removed member: all checks passed' as result;

rollback;
