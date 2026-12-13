-- Visit photos test (migration 20261212000022). A tech uploads a photo only
-- into their own open visit's holding folder ("incoming/…"); they can't write
-- a real photo or a photo record at all: only the server can (service role),
-- and even then only for the taker's own open visit, with the file in place,
-- the time as the file said unless entered later. Others in the firm and other
-- firms see nothing; the office sees saved photos. Only the taker removes a
-- photo, while the visit is open: the record stays (who, when). After
-- check-out nothing changes.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented): Admin A, Tech One (the photos), Tech Two (same firm),
-- Admin B (another firm).

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b0', 'admin.b@example.test', 'authenticated', 'authenticated', now());
insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');
insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a0', 'admin'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b0', 'admin');
insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a0');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0'),
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a0');
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a2', now() - interval '2 hours'),
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000000a3', now() - interval '2 hours');

set local role authenticated;
select set_config('storage.allow_delete_query', 'true', true);

-- 1. Tech One uploads into their own open visit's holding folder only.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into storage.objects (bucket_id, name, owner_id) values
  ('visit-photos', 'incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg', '00000000-0000-0000-0000-0000000000a2');
do $$
declare bad text;
begin
  foreach bad in array array[
    '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c9.jpg',           -- the real photo folder
    'incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a152/00000000-0000-0000-0000-0000000000c9.jpg',  -- Tech Two's visit
    'incoming/00000000-0000-0000-0000-00000000f00b/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c9.jpg',  -- wrong firm
    'incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/../x.jpg'                                   -- made-up path
  ] loop
    begin
      insert into storage.objects (bucket_id, name, owner_id) values ('visit-photos', bad, '00000000-0000-0000-0000-0000000000a2');
      raise exception 'FAIL 1: uploaded to %', bad;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

-- 2. A tech can't write a photo record at all, even a correct one.
do $$
begin
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, created_by) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), now(), 'image/jpeg', 1000, '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg',
       '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 2: a tech wrote a photo record directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 3. The server (service role) writes the checked photo and its record, under the database's own checks.
reset role;
set local role service_role;
do $$
declare
  path constant text := '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg';
begin
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, created_by) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), now(), 'image/jpeg', 1000, path, '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 3a: a record saved without its file';
  exception when foreign_key_violation then null;
  end;
  insert into storage.objects (bucket_id, name) values ('visit-photos', path);
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, created_by) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), now(), 'image/jpeg', 1000, path, '00000000-0000-0000-0000-0000000000a3');
    raise exception 'FAIL 3b: a photo saved on someone else''s visit';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, created_by) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now() - interval '1 hour', now() - interval '3 days', 'image/jpeg', 1000, path, '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 3c: a time differing from the photo''s saved without "entered later"';
  exception when check_violation then null;
  end;
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, created_by, removed_at, removed_by) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), now(), 'image/jpeg', 1000, path, '00000000-0000-0000-0000-0000000000a2', now(), '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 3d: a new photo saved already removed';
  exception when check_violation then null;
  end;
  insert into public.visit_photos (id, firm_id, job_id, visit_id, work_area, where_on_site, taken_at, file_taken_at, entered_later, later_reason, content_type, bytes, storage_path, created_by, saved_at) values
    ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
     'Basement', 'NE corner, containment wall', now() - interval '2 hours 10 minutes', now() - interval '2 hours 10 minutes', false, null, 'image/jpeg', 1000, path,
     '00000000-0000-0000-0000-0000000000a2', '2000-01-01');
  if (select saved_at from public.visit_photos where id = '00000000-0000-0000-0000-0000000000c1') < now() - interval '1 minute' then
    raise exception 'FAIL 3e: the sent saved_at was kept instead of the database''s';
  end if;
end $$;
reset role;
set local role authenticated;

-- 4. Who sees what: the taker sees the photo and their held file; the office sees the photo, not held files;
--    Tech Two and another firm see nothing. Nobody edits a record or deletes a saved photo's file.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
declare n integer;
begin
  if (select count(*) from public.visit_photos) <> 1 or (select count(*) from storage.objects where bucket_id = 'visit-photos') <> 2 then
    raise exception 'FAIL 4a: the taker could not see their photo and held file';
  end if;
  begin
    update public.visit_photos set where_on_site = 'Changed' where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL 4b: a photo record was edited';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where name = '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 4c: a saved photo''s file was deleted by a tech'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_photos) <> 1 or (select count(*) from storage.objects where bucket_id = 'visit-photos') <> 1
     or exists (select 1 from storage.objects where name like 'incoming/%') then
    raise exception 'FAIL 4d: the office should see the saved photo only';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.visit_photos) or exists (select 1 from storage.objects where bucket_id = 'visit-photos') then
    raise exception 'FAIL 4e: another tech saw the photo';
  end if;
  begin
    perform public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL 4f: another tech removed the photo';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.visit_photos) or exists (select 1 from storage.objects where bucket_id = 'visit-photos') then
    raise exception 'FAIL 4g: another firm saw the photo';
  end if;
end $$;

-- 5. Tech One removes the photo (safe to repeat; record kept) and deletes their held file.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
declare n integer;
begin
  if public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1') <> '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg' then
    raise exception 'FAIL 5a: remove did not return the file';
  end if;
  perform public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1');
  if (select removed_by from public.visit_photos where id = '00000000-0000-0000-0000-0000000000c1') <> '00000000-0000-0000-0000-0000000000a2' then
    raise exception 'FAIL 5b: the removal was not recorded';
  end if;
  delete from storage.objects where name like 'incoming/%0000000000c1.jpg';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 5c: the held file could not be deleted by its uploader'; end if;
end $$;

-- 6. After check-out: no uploads, no records (even from the server), no removals.
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';
do $$
begin
  begin
    insert into storage.objects (bucket_id, name, owner_id) values
      ('visit-photos', 'incoming/00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c4.jpg', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 6a: uploaded after check-out';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL 6b: removed after check-out';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role service_role;
do $$
begin
  insert into storage.objects (bucket_id, name) values ('visit-photos', '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c5.jpg');
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, created_by) values
      ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), now(), 'image/jpeg', 1000, '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c5.jpg',
       '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 6c: the server saved a photo after check-out';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'visit_photos: all checks passed' as result;

rollback;
