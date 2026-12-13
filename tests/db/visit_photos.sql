-- Visit photos test (migration 20261212000022). A tech uploads a photo file
-- only into their own open visit's folder, and its record saves only once the
-- file is there. Others in the firm and other firms can't see it; the office
-- can. Nobody edits a photo record. Only the tech who took it removes it, while
-- the visit is open: the record stays (who, when), then the file can be
-- deleted; a live photo's file can't be. After check-out nothing changes.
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

-- 1. Tech One uploads into their own open visit's folder; not into Tech Two's, and not a made-up path.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into storage.objects (bucket_id, name, owner_id) values
  ('visit-photos', '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg', '00000000-0000-0000-0000-0000000000a2'),
  ('visit-photos', '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c3.jpg', '00000000-0000-0000-0000-0000000000a2');
do $$
begin
  begin
    insert into storage.objects (bucket_id, name, owner_id) values
      ('visit-photos', '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a152/00000000-0000-0000-0000-0000000000c9.jpg', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 1a: uploaded into someone else''s visit folder';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values
      ('visit-photos', '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/../x.jpg', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 1b: uploaded to a made-up path';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. A photo record needs its file first; with it, it saves (server time stamped).
do $$
begin
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, content_type, bytes, storage_path) values
      ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), 'image/jpeg', 1000, '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c2.jpg');
    raise exception 'FAIL 2a: a photo record saved without its file';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, content_type, bytes, storage_path) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), 'image/jpeg', 1000, '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c3.jpg');
    raise exception 'FAIL 2b: a record pointed at another photo''s file';
  exception when check_violation then null;
  end;
end $$;
insert into public.visit_photos (id, firm_id, job_id, visit_id, work_area, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path, saved_at) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
   'Basement', 'NE corner, containment wall', now() - interval '5 minutes', now() - interval '5 minutes', 'image/jpeg', 1000,
   '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c1.jpg', '2000-01-01');
do $$
begin
  if (select saved_at from public.visit_photos where id = '00000000-0000-0000-0000-0000000000c1') < now() - interval '1 minute' then
    raise exception 'FAIL 2c: the phone''s saved_at was kept instead of the server''s';
  end if;
end $$;

-- 2d. The time can be changed by hand (entered later, with a reason), keeping the file's own; not silently.
do $$
begin
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, file_taken_at, content_type, bytes, storage_path) values
      ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now() - interval '1 hour', now() - interval '3 days', 'image/jpeg', 1000, '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c3.jpg');
    raise exception 'FAIL 2d: a time differing from the photo''s saved without "entered later"';
  exception when check_violation then null;
  end;
end $$;

-- 3. Nobody edits a photo record; a live photo's file can't be deleted.
do $$
declare n integer;
begin
  begin
    update public.visit_photos set where_on_site = 'Changed' where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL 3a: a photo record was edited';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where name like '%0000000000c1.jpg';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 3b: a live photo''s file was deleted'; end if;
end $$;

-- 4. Tech Two (same firm) sees neither the record nor the file, and can't remove it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.visit_photos) or exists (select 1 from storage.objects where bucket_id = 'visit-photos') then
    raise exception 'FAIL 4a: another tech saw the photo';
  end if;
  begin
    perform public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL 4b: another tech removed the photo';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. Another firm's admin sees nothing; this firm's admin sees the record and the file.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.visit_photos) or exists (select 1 from storage.objects where bucket_id = 'visit-photos') then
    raise exception 'FAIL 5a: another firm saw the photo';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_photos) <> 1 or (select count(*) from storage.objects where bucket_id = 'visit-photos') <> 2 then
    raise exception 'FAIL 5b: the office could not see the photo';
  end if;
end $$;

-- 6. Tech One removes it (safe to repeat): the record stays, marked; then the file can go.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
declare n integer;
begin
  if public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1') not like '%0000000000c1.jpg' then
    raise exception 'FAIL 6a: remove did not return the file';
  end if;
  perform public.remove_visit_photo('00000000-0000-0000-0000-0000000000c1');
  if (select removed_by from public.visit_photos where id = '00000000-0000-0000-0000-0000000000c1') <> '00000000-0000-0000-0000-0000000000a2' then
    raise exception 'FAIL 6b: the removal was not recorded';
  end if;
  delete from storage.objects where name like '%0000000000c1.jpg';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 6c: the removed photo''s file could not be deleted'; end if;
end $$;

-- 7. After check-out: no new uploads, records or removals; an unsaved file stays.
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';
do $$
declare n integer;
begin
  begin
    insert into storage.objects (bucket_id, name, owner_id) values
      ('visit-photos', '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c4.jpg', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'FAIL 7a: uploaded after check-out';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.visit_photos (id, firm_id, job_id, visit_id, where_on_site, taken_at, content_type, bytes, storage_path) values
      ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000a151',
       'Hallway', now(), 'image/jpeg', 1000, '00000000-0000-0000-0000-00000000f00a/00000000-0000-0000-0000-00000000a151/00000000-0000-0000-0000-0000000000c3.jpg');
    raise exception 'FAIL 7b: a photo saved after check-out';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where name like '%0000000000c3.jpg';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 7c: a file was deleted after check-out'; end if;
end $$;

reset role;
select 'visit_photos: all checks passed' as result;

rollback;
