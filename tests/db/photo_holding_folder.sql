-- Photo holding folder test (migration 20261213000028). Only a real-shaped path in the
-- uploader's own open visit, while they are an active member of its firm, for uploading
-- and for seeing a held file.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
-- Cast (all invented): Tech T (the visit), Tech U (same firm).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a2', 'tech.t@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.u@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a2');
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a2', now());

-- A held file of Tech T's (as storage would record it after their upload).
insert into storage.objects (bucket_id, name, owner_id) values
  ('visit-photos', 'incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/11111111-2222-4333-8444-555555555555.jpg', '00000000-0000-0000-0000-0000000000a2');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from storage.objects where bucket_id = 'visit-photos' and name like 'incoming/%') <> 1 then raise exception 'FAIL 0: the uploader can''t see their held file'; end if;
end $$;
do $$
declare
  base text := 'incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/';
begin
  if not private.is_my_open_visit_incoming(base || '11111111-2222-4333-8444-555555555555.jpg') then raise exception 'FAIL 1: own open visit refused'; end if;
  if private.is_my_open_visit_incoming(base || '------------------------------------.jpg') then raise exception 'FAIL 2: a photo name that is not an id'; end if;
  if private.is_my_open_visit_incoming(base || '11111111-2222-4333-8444-555555555555.gif') then raise exception 'FAIL 3: another file type'; end if;
  if private.is_my_open_visit_incoming(base || '11111111-2222-4333-8444-555555555555.jpg/../x.jpg') then raise exception 'FAIL 4: an odd path'; end if;
  if private.is_my_open_visit_incoming(base || '11111111-2222-4333-8444-55555555555A.jpg') then raise exception 'FAIL 5: capital letters'; end if;
end $$;

-- Another tech of the firm: not their visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$ begin
  if private.is_my_open_visit_incoming('incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/11111111-2222-4333-8444-555555555555.jpg') then raise exception 'FAIL 6: another tech''s visit'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'visit-photos' and name like 'incoming/%') then raise exception 'FAIL 6b: another tech saw a held file'; end if;
end $$;

-- Tech T removed from the firm, visit still open: no more uploads.
reset role;
update public.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000000a2';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if private.is_my_open_visit_incoming('incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/11111111-2222-4333-8444-555555555555.jpg') then raise exception 'FAIL 7: a removed member uploaded'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'visit-photos' and name like 'incoming/%') then raise exception 'FAIL 8: a removed member saw their held file'; end if;
end $$;

reset role;
select 'photo holding folder: all checks passed' as result;

rollback;
