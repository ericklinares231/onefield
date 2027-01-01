-- Every-function and every-file-folder isolation test: the other half of
-- every_table_isolation.sql, with the same set-up. Another firm's admin, reviewer and tech,
-- and someone with no firm, call every function on the Test firm's records and try to
-- list, add and delete files in every folder; and someone signed out reaches nothing.
-- The list comes from the database: a new function, or a new version of one, fails this
-- test until it's added to "calls".
--
-- Runs inside a transaction and rolls back at the end, so it leaves nothing behind.

begin;

-- A visit of the Test firm that has a bit of everything.
create temp table ctx on commit drop as
select f.id as firm, v.id as visit, v.job_id as job, v.user_id as tech,
  (select m.user_id from public.memberships m where m.firm_id = f.id and m.role = 'admin' and m.active limit 1) as admin,
  (select i.id from public.visit_scope_items i where i.firm_id = f.id and i.job_id = v.job_id limit 1) as scope_item,
  (select j.id from public.job_materials j where j.job_id = v.job_id limit 1) as material,
  '00000000-0000-0000-0000-00000000f00b'::uuid as firm_b
from public.firms f join public.visits v on v.firm_id = f.id
where f.name = 'Test firm'
  and exists (select 1 from public.visit_photos x where x.visit_id = v.id)
  and exists (select 1 from public.work_rechecks x where x.visit_id = v.id)
  and exists (select 1 from public.air_samples x where x.visit_id = v.id and x.purpose <> 'blank')
order by v.checked_in_at desc limit 1;

do $$
begin
  if (select count(*) from ctx where admin is not null and scope_item is not null and material is not null) <> 1 then
    raise exception 'FAIL 0a: the Test firm has no admin, visit, scope or material: run the browser tests first';
  end if;
end $$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', 'reviewer.b@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b3', 'tech.b@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'nobody@example.test', 'authenticated', 'authenticated');
insert into public.firms (id, name) select firm_b, 'Firm B (test)' from ctx;
insert into public.memberships (firm_id, user_id, role)
  select firm_b, u.id::uuid, u.role from ctx, (values
    ('00000000-0000-0000-0000-0000000000b1', 'admin'),
    ('00000000-0000-0000-0000-0000000000b2', 'reviewer'),
    ('00000000-0000-0000-0000-0000000000b3', 'tech')) u (id, role);

-- Records the Test firm hasn't made. Triggers are off for these lines only.
set local session_replication_role = replica;
insert into public.scope_changes (id, firm_id, job_id, visit_id, scope_item_id, material, location, approved_by, basis, added_material_id, at, created_by)
  select gen_random_uuid(), firm, job, visit, scope_item, 'Caulk', 'Kitchen', 'Test', 'assumed', material, now(), tech from ctx;
insert into public.job_documents (id, firm_id, kind, file_name, storage_path, page_count, pages, uploaded_by)
  select '00000000-0000-0000-0000-0000000d0c01', firm, 'inspection_report', 'report.pdf', firm || '/report-1.pdf', 1, '[]', admin from ctx;
-- Open the visit, a pump and a material again: a closed one is refused to everybody, which
-- would hide a rule that forgot to ask whose it is.
update public.visits set checked_out_at = null, checked_out_saved_at = null, checkout_entered_later = false, checkout_reason = null where id = (select visit from ctx);
update public.air_samples set stopped_at = null, stop_saved_at = null, flow_post_lpm = null, stop_entered_later = false, stop_reason = null
  where visit_id = (select visit from ctx) and purpose <> 'blank';
update public.job_materials set confirmed_at = null, confirmed_by = null where id = (select material from ctx);
insert into storage.objects (bucket_id, name) select 'job-documents', firm || '/report-1.pdf' from ctx;
set local session_replication_role = origin;

create temp table people (who text, id uuid) on commit drop;
insert into people values
  ('Firm B''s admin', '00000000-0000-0000-0000-0000000000b1'),
  ('Firm B''s reviewer', '00000000-0000-0000-0000-0000000000b2'),
  ('Firm B''s tech', '00000000-0000-0000-0000-0000000000b3'),
  ('someone with no firm', '00000000-0000-0000-0000-0000000000c1');
create temp table problems (what text) on commit drop;
create temp table tried (what text, n int) on commit drop;

grant select on ctx to authenticated;

-- The Test firm's own records, to copy and aim at.
create temp table records on commit drop as select
  (select p.id from public.visit_photos p where p.visit_id = ctx.visit and p.removed_at is null limit 1) as photo,
  (select a.purpose from public.ai_requests a limit 1) as purpose,
  (select to_jsonb(x) from public.visit_scopes x where x.visit_id = ctx.visit limit 1) as scope_row,
  (select to_jsonb(x) from public.scope_changes x where x.visit_id = ctx.visit limit 1) as change_row,
  (select to_jsonb(x) from public.job_materials x where x.id = ctx.material) as material_row,
  (select to_jsonb(x) from public.pre_work_inspections x where x.visit_id = ctx.visit limit 1) as inspection_row
from ctx;
do $$ begin
  if exists (select 1 from records where photo is null or purpose is null or scope_row is null or change_row is null or material_row is null or inspection_row is null) then
    raise exception 'FAIL 0b: the visit is missing a record to aim at';
  end if;
end $$;
grant select on records to authenticated;

-- 1. Every function a signed-in person can call, aimed at the Test firm's records.
create temp table calls (f text primary key, how text, ok_codes text[]) on commit drop;
insert into calls values
  ('am_i_app_owner()', null, null), ('claim_my_invitations()', null, null),
  ('i_have_a_password()', null, null), ('mark_my_password_set()', null, null), -- about yourself only
  ('owner_firms()', 'public.owner_firms()', '{42501}'),
  ('owner_log()', 'public.owner_log()', '{42501}'),
  ('owner_create_firm(text,text,text)', 'public.owner_create_firm(''Firm C (test)'', ''c@example.test'', ''active'')', '{42501}'),
  ('owner_invite_admin(uuid,text)', 'public.owner_invite_admin((select firm from ctx), ''c@example.test'')', '{42501}'),
  ('owner_set_firm_status(uuid,text,text)', 'public.owner_set_firm_status((select firm from ctx), ''paused'', ''test'')', '{42501}'),
  ('claim_ai_request(uuid,text)', 'public.claim_ai_request((select job from ctx), (select purpose from records))', '{42501}'),
  ('remove_visit_photo(uuid)', 'public.remove_visit_photo((select photo from records))', '{42501}'),
  ('add_job_worker(uuid,uuid,text,text,text,text,text)', 'public.add_job_worker(gen_random_uuid(), (select visit from ctx), ''JE'', repeat(''a'', 64), ''v1:'' || repeat(''A'', 24), ''v1:'' || repeat(''A'', 24), ''k1'')', '{42501,P0001}'),
  ('create_quick_job(uuid,jsonb,jsonb,uuid)', 'public.create_quick_job((select firm from ctx), ''{"job_type":"asbestos_monitoring","client_name":"Client","job_number":"","address":"1 Test St","state":"MD"}'', ''[]'', null)', '{42501}'),
  ('create_job_from_document(uuid,uuid,jsonb,jsonb)', 'public.create_job_from_document((select firm from ctx), ''00000000-0000-0000-0000-0000000d0c01'', ''{"job_type":"asbestos_monitoring","client_name":"Client","job_number":"","address":"1 Test St","state":"MD"}'', ''[]'')', '{42501,P0001}'),
  ('save_visit_scope(jsonb,jsonb,jsonb)', 'public.save_visit_scope((select scope_row || jsonb_build_object(''id'', gen_random_uuid()) from records), ''[]'', ''[]'')', '{42501}'),
  ('save_scope_change(jsonb,jsonb)', 'public.save_scope_change((select change_row || jsonb_build_object(''id'', gen_random_uuid()) from records), (select material_row || jsonb_build_object(''id'', gen_random_uuid()) from records))', '{42501}'),
  ('save_pre_work_inspection(jsonb,jsonb)', 'public.save_pre_work_inspection((select inspection_row || jsonb_build_object(''id'', gen_random_uuid()) from records), ''[]'')', '{42501}');

do $$
declare who record; c record; missing text; code text; msg text; n int := 0;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into missing from pg_proc p
  where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
    and not exists (select 1 from calls where f = p.oid::regprocedure::text);
  if missing is not null then raise exception 'FAIL 1a: functions this test doesn''t know: %. Add them to "calls"', missing; end if;
  for who in select * from people loop
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    for c in select * from calls where how is not null loop
      perform set_config('role', 'authenticated', true);
      begin
        execute 'select * from ' || c.how;
        code := 'worked';
      exception when others then
        code := sqlstate; msg := sqlerrm;
      end;
      perform set_config('role', 'postgres', true);
      n := n + 1;
      if code = 'worked' then insert into problems values (format('%s can use %s on the Test firm', who.who, c.f));
      elsif not code = any (c.ok_codes) then insert into problems values (format('%s using %s: refused, but not by the security rules (%s %s)', who.who, c.f, code, msg));
      end if;
    end loop;
  end loop;
  insert into tried values ('functions', n);
end $$;

-- Control: the same calls do work for the people they're for (each undone at once).
do $$
declare c record;
begin
  for c in select calls.f, calls.how, case when calls.f like 'remove_visit_photo%' then ctx.tech else ctx.admin end as id from calls, ctx
           where calls.f like any (array['remove_visit_photo%', 'claim_ai_request%', 'create_quick_job%', 'create_job_from_document%']) loop
    perform set_config('request.jwt.claims', json_build_object('sub', c.id, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    begin
      execute 'select * from ' || c.how;
      raise exception 'worked' using errcode = 'ZZ001';
    exception when sqlstate 'ZZ001' then null;
      when others then
        perform set_config('role', 'postgres', true);
        insert into problems values (format('Control: %s doesn''t work for the Test firm either (%s)', c.f, sqlerrm));
    end;
    perform set_config('role', 'postgres', true);
  end loop;
end $$;

-- 2. Files: every folder, every outsider. Nobody lists, adds to or deletes another firm's files.
do $$
declare who record; b record; n bigint; code text; f text; tries int := 0;
begin
  select string_agg(k.id, ', ') into f from storage.buckets k where k.public or not exists (select 1 from storage.objects o where o.bucket_id = k.id);
  if f is not null then raise exception 'FAIL 2a: public, or no file to test with: %', f; end if;
  for who in select * from people loop
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    for b in select k.id, (select o.name from storage.objects o where o.bucket_id = k.id limit 1) as name from storage.buckets k loop
      perform set_config('role', 'authenticated', true);
      select count(*) into n from storage.objects where bucket_id = b.id;
      perform set_config('role', 'postgres', true);
      if n > 0 then insert into problems values (format('%s can see %s files in %s', who.who, n, b.id)); end if;
      foreach f in array array[
        regexp_replace(b.name, '[^/]+(\.\w+)$', gen_random_uuid() || '\1'),
        (select format('incoming/%s/%s/%s.jpg', firm, visit, gen_random_uuid()) from ctx),
        (select format('%s/%s.pdf', firm, gen_random_uuid()) from ctx)] loop
        perform set_config('role', 'authenticated', true);
        begin
          insert into storage.objects (bucket_id, name, owner_id) values (b.id, f, who.id::text);
          code := 'added';
        exception when others then code := sqlstate;
        end;
        perform set_config('role', 'postgres', true);
        if code <> '42501' then insert into problems values (format('%s adding a file to %s: %s', who.who, b.id, code)); end if;
        tries := tries + 1;
      end loop;
      -- Supabase refuses deletes by SQL unless told otherwise; told otherwise, the rules still must.
      perform set_config('storage.allow_delete_query', 'true', true);
      perform set_config('role', 'authenticated', true);
      begin
        delete from storage.objects where bucket_id = b.id;
        get diagnostics n = row_count;
        code := case when n > 0 then 'deleted' else 'none' end;
      exception when others then code := sqlstate;
      end;
      perform set_config('role', 'postgres', true);
      if code <> 'none' then insert into problems values (format('%s deleting files in %s: %s', who.who, b.id, code)); end if;
      tries := tries + 2;
    end loop;
  end loop;
  -- The delete and change rules by themselves (see every_table_isolation.sql, part 2), and who can read: a
  -- control that the Test firm's admin sees files in the folders people read from ("signatures" is server-only).
  for who in select * from people union all select null, admin from ctx loop
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    for b in select y.policyname, y.qual from pg_policies y where y.schemaname = 'storage' and y.tablename = 'objects' and y.cmd in ('UPDATE', 'DELETE', 'ALL') and who.who is not null loop
      execute format('select count(*) from storage.objects where %s', b.qual) into n;
      if n > 0 then insert into problems values (format('%s passes the file rule "%s" for %s files', who.who, b.policyname, n)); end if;
      tries := tries + 1;
    end loop;
    for b in select k.id from storage.buckets k where who.who is null and k.id <> 'signatures' loop
      perform set_config('role', 'authenticated', true);
      select count(*) into n from storage.objects where bucket_id = b.id;
      perform set_config('role', 'postgres', true);
      if n = 0 then insert into problems values ('Control: the Test firm''s own admin sees no files in ' || b.id); end if;
    end loop;
  end loop;
  insert into tried values ('files', tries);
end $$;

-- 3. Signed out: no table and no function at all.
do $$
declare f text;
begin
  select string_agg(c.relname, ', ') into f from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and (has_any_column_privilege('anon', c.oid, 'select, insert, update') or has_table_privilege('anon', c.oid, 'delete'));
  if f is not null then insert into problems values ('A signed-out visitor can reach ' || f); end if;
  select string_agg(p.proname, ', ') into f from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute');
  if f is not null then insert into problems values ('A signed-out visitor can call ' || f); end if;
end $$;

do $$
declare f text;
begin
  select string_agg(what, E'\n') into f from problems;
  if f is not null then raise exception E'FAIL: every-function isolation\n%', f; end if;
end $$;

select 'PASS: every-function and file isolation: 4 outsiders, tried '
  || (select string_agg(n || ' ' || what, ', ' order by what) from tried) as result;

rollback;
