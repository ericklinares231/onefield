-- Every-table isolation test: another firm's people try everything on a firm's data.
--
-- firm_isolation.sql checks the main tables by hand. This one asks the database for its
-- list of tables, functions and file folders, so a new one is tested without anyone
-- remembering to. It fails if a new table or function isn't covered.
--
-- "The firm" is the made-up Test firm of the browser tests (tests/e2e/seed.mjs), which
-- has rows in nearly every table; the empty ones get a row here. Outsiders (invented):
-- an admin, a reviewer and a tech of Firm B, and someone signed in with no firm.
-- Control: the Test firm's own admin can see the rows the outsiders can't.
--
-- Runs inside a transaction and rolls back at the end, so it leaves nothing behind.

begin;

create temp table ctx on commit drop as
select f.id as firm, v.id as visit, v.job_id as job, v.user_id as tech,
  (select m.user_id from public.memberships m where m.firm_id = f.id and m.role = 'admin' and m.active limit 1) as admin,
  (select i.id from public.visit_scope_items i where i.firm_id = f.id limit 1) as scope_item,
  (select j.id from public.job_materials j where j.firm_id = f.id limit 1) as material,
  '00000000-0000-0000-0000-00000000f00b'::uuid as firm_b
from public.firms f join public.visits v on v.firm_id = f.id
where f.name = 'Test firm' order by v.checked_in_at desc limit 1;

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

-- A row for the tables the Test firm hasn't used. Triggers are off for these lines only:
-- what's tested is who can reach the rows, not how they are made.
set local session_replication_role = replica;
insert into public.job_workers (id, firm_id, job_id, visit_id, number, initials, match_hash, created_by)
  select '00000000-0000-0000-0000-0000000008a1', firm, job, visit, 9999, 'ZZ', repeat('e', 64), tech from ctx;
insert into public.job_worker_identities (worker_id, firm_id, name_enc, last4_enc, key_id, created_by)
  select '00000000-0000-0000-0000-0000000008a1', firm, 'v1:' || repeat('A', 24), 'v1:' || repeat('A', 24), 'k1', tech from ctx;
insert into public.worker_identity_views (firm_id, worker_id, viewed_by)
  select firm, '00000000-0000-0000-0000-0000000008a1', admin from ctx;
insert into public.worker_data_rules (firm_id, delete_after_months, saved_by) select firm, 12, admin from ctx;
insert into public.minimum_changes (id, firm_id, job_id, visit_id, work_area, rule, minimum, applies_to, reason, created_by)
  select gen_random_uuid(), firm, job, visit, 'Kitchen', 'clearance', 2, 'today', 'test', tech from ctx;
insert into public.scope_changes (id, firm_id, job_id, visit_id, scope_item_id, material, location, approved_by, basis, added_material_id, at, created_by)
  select gen_random_uuid(), firm, job, visit, scope_item, 'Caulk', 'Kitchen', 'Test', 'assumed', material, now(), tech from ctx;
insert into public.app_owner_log (owner_id, action, firm_id, detail) select admin, 'set status', firm, 'test' from ctx;
insert into public.invitations (firm_id, email, role, invited_by) select firm, 'invited@example.test', 'tech', admin from ctx;
insert into public.job_documents (firm_id, kind, file_name, storage_path, page_count, pages, uploaded_by)
  select firm, 'inspection_report', 'report.pdf', firm || '/report-1.pdf', 1, '[]', admin from ctx;
-- Firm B's own rows, for trying to move them into the Test firm.
insert into public.jobs (id, firm_id, client_name, address, state, job_type, created_by)
  select '00000000-0000-0000-0000-00000000b0b1', firm_b, 'Client', '1 Test St', 'MD', 'asbestos_monitoring', '00000000-0000-0000-0000-0000000000b1' from ctx;
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by)
  select '00000000-0000-0000-0000-00000000b0b1', firm_b, '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000b1' from ctx;
insert into public.firm_report_wording (firm_id, wording, updated_by) select firm_b, '{}', '00000000-0000-0000-0000-0000000000b1' from ctx;
set local session_replication_role = origin;

-- Whose rows are whose, per table. others: everything not Firm B's; target: the Test firm's only.
create temp table plan (t text primary key, others text not null, target text not null, sample jsonb) on commit drop;
insert into plan (t, others, target)
select c.relname,
  format('firm_id <> %L', ctx.firm_b), format('firm_id = %L', ctx.firm)
from ctx, pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
  and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'firm_id' and not a.attisdropped);
insert into plan (t, others, target)
select x.t, x.others, x.target from ctx, lateral (values
  ('firms', format('id <> %L', firm_b), format('id = %L', firm)),
  ('profiles', 'id::text not like ''00000000-0000-0000-0000-0000000000%''', format('id = %L', admin)),
  ('user_signatures', 'true', format('user_id in (select m.user_id from public.memberships m where m.firm_id = %L)', firm)),
  ('app_owners', 'true', 'true')) x (t, others, target);

do $$
declare p record; missing text;
begin
  select string_agg(c.relname, ', ') into missing from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f') and not exists (select 1 from plan where t = c.relname);
  if missing is not null then
    raise exception 'FAIL 0b: tables with no firm_id this test doesn''t know: %. Add them to "plan"', missing;
  end if;
  select string_agg(c.relname, ', ') into missing from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if missing is not null then raise exception 'FAIL 0c: row-level security is off on %', missing; end if;
  for p in select * from plan loop
    execute format('update plan set sample = (select to_jsonb(x) from public.%I x where %s limit 1) where t = %L', p.t, p.target, p.t);
  end loop;
  select string_agg(t, ', ') into missing from plan where sample is null;
  if missing is not null then
    raise exception 'FAIL 0d: nothing to test in %: add a Test firm row for it above', missing;
  end if;
end $$;

grant select on ctx, plan to authenticated;
create temp table people (who text, id uuid) on commit drop;
insert into people values
  ('Firm B''s admin', '00000000-0000-0000-0000-0000000000b1'),
  ('Firm B''s reviewer', '00000000-0000-0000-0000-0000000000b2'),
  ('Firm B''s tech', '00000000-0000-0000-0000-0000000000b3'),
  ('someone with no firm', '00000000-0000-0000-0000-0000000000c1');
create temp table problems (what text) on commit drop;
create temp table tried (what text, n int) on commit drop;

-- 1. Every table, every outsider: read, change, delete, add, and add to their own firm
--    while pointing at the Test firm's job, visit or sample.
do $$
declare
  p record; who record; col record; n bigint; cols text; r jsonb; own boolean;
  reads int := 0; changes int := 0; deletes int := 0; adds int := 0; code text; msg text;
begin
  for who in select * from people loop
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    for p in select pl.*, c.oid from plan pl join pg_class c on c.relname = pl.t and c.relnamespace = 'public'::regnamespace order by pl.t loop
      -- Read.
      if has_any_column_privilege('authenticated', p.oid, 'select') then
        perform set_config('role', 'authenticated', true);
        begin
          execute format('select count(*) from public.%I where %s', p.t, p.others) into n;
          msg := case when n > 0 then format('%s can read %s rows of %s', who.who, n, p.t) end;
        exception when others then
          msg := format('%s reading %s: not a clean answer (%s)', who.who, p.t, sqlerrm);
        end;
        perform set_config('role', 'postgres', true);
        reads := reads + 1;
        if msg is not null then insert into problems values (msg); end if;
      end if;
      -- Change: each column a signed-in person may change at all.
      for col in select a.attname from pg_attribute a where a.attrelid = p.oid and a.attnum > 0 and not a.attisdropped
                 and has_column_privilege('authenticated', p.oid, a.attnum, 'update') loop
        perform set_config('role', 'authenticated', true);
        begin
          execute format('update public.%I set %I = %I where %s', p.t, col.attname, col.attname, p.target);
          get diagnostics n = row_count;
          msg := case when n > 0 then format('%s can change %s.%s', who.who, p.t, col.attname) end;
        exception when others then
          msg := format('%s changing %s.%s: not a clean answer (%s)', who.who, p.t, col.attname, sqlerrm);
        end;
        perform set_config('role', 'postgres', true);
        changes := changes + 1;
        if msg is not null then insert into problems values (msg); end if;
      end loop;
      -- Delete.
      if has_table_privilege('authenticated', p.oid, 'delete') then
        perform set_config('role', 'authenticated', true);
        begin
          execute format('delete from public.%I where %s', p.t, p.target);
          get diagnostics n = row_count;
          msg := case when n > 0 then format('%s can delete from %s', who.who, p.t) end;
        exception when others then
          msg := format('%s deleting from %s: not a clean answer (%s)', who.who, p.t, sqlerrm);
        end;
        perform set_config('role', 'postgres', true);
        deletes := deletes + 1;
        if msg is not null then insert into problems values (msg); end if;
      end if;
      -- Add: a copy of the Test firm's row, under a new id and the outsider's own name.
      if has_any_column_privilege('authenticated', p.oid, 'insert') then
        select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into cols from pg_attribute a
          where a.attrelid = p.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
            and has_column_privilege('authenticated', p.oid, a.attnum, 'insert');
        r := p.sample;
        if r ? 'id' and p.t not in ('firms', 'profiles') then r := r || jsonb_build_object('id', gen_random_uuid()); end if;
        select r || coalesce(jsonb_object_agg(a.attname, who.id), '{}') into r
          from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
          where k.conrelid = p.oid and k.contype = 'f' and k.confrelid = 'public.profiles'::regclass and r ->> a.attname is not null;
        foreach own in array array[false, true] loop
          if own then
            -- Only tables that hang off something else of the firm's (a job, a visit, a sample).
            continue when not exists (select 1 from pg_constraint k where k.conrelid = p.oid and k.contype = 'f'
              and k.confrelid not in ('public.firms'::regclass, 'public.profiles'::regclass, 'auth.users'::regclass));
            r := r || jsonb_build_object('firm_id', (select firm_b from ctx));
          end if;
          -- Into the Test firm: with triggers off, so the security rules alone must refuse it.
          if not own then execute 'set local session_replication_role = replica'; end if;
          perform set_config('role', 'authenticated', true);
          begin
            execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', p.t, cols, cols, p.t) using r;
            code := 'added';
          exception when others then
            code := sqlstate; msg := sqlerrm;
          end;
          perform set_config('role', 'postgres', true);
          execute 'set local session_replication_role = origin';
          adds := adds + 1;
          -- 42501: refused by the security rules. 23503: (own firm) the job or visit isn't that
          -- firm's. 23514: (own firm) the file isn't in that firm's folder.
          if code = 'added' then
            insert into problems values (format('%s can add to %s%s', who.who, p.t, case when own then ' in their own firm, pointing at the Test firm''s records' else '' end));
          elsif not (code = '42501' or (own and code in ('23503', '23514'))) then
            insert into problems values (format('%s adding to %s%s: refused, but not by the security rules (%s %s)', who.who, p.t, case when own then ' (own firm)' else '' end, code, msg));
          end if;
        end loop;
      end if;
    end loop;
  end loop;
  insert into tried values ('reads', reads), ('changes', changes), ('deletes', deletes), ('adds', adds);
end $$;

-- Where a row's firm can be written at all, Firm B's admin can't move their own row into the Test firm.
do $$
declare p record; n bigint; code text; moves int := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
  for p in select pl.t from plan pl join pg_class c on c.relname = pl.t and c.relnamespace = 'public'::regnamespace
           join pg_attribute a on a.attrelid = c.oid and a.attname = 'firm_id'
           where has_column_privilege('authenticated', c.oid, a.attnum, 'update') loop
    execute format('select count(*) from public.%I where firm_id = (select firm_b from ctx)', p.t) into n;
    if n = 0 then raise exception 'FAIL 1a: a row''s firm can be written in %: add a Firm B row for it above', p.t; end if;
    perform set_config('role', 'authenticated', true);
    begin
      execute format('update public.%I set firm_id = %L where firm_id = %L', p.t, (select firm from ctx), (select firm_b from ctx));
      get diagnostics n = row_count;
      code := case when n > 0 then 'moved' else '42501' end;
    exception when others then code := sqlstate;
    end;
    perform set_config('role', 'postgres', true);
    if code <> '42501' then insert into problems values (format('Firm B''s admin moving a %s row into the Test firm: %s', p.t, code)); end if;
    moves := moves + 1;
  end loop;
  insert into tried values ('moves', moves);
end $$;

-- 2. Every function a signed-in person can call, aimed at the Test firm's records.
create temp table calls (f text primary key, how text, ok_codes text[]) on commit drop;
insert into calls values
  ('am_i_app_owner', null, null), ('claim_my_invitations', null, null),
  ('i_have_a_password', null, null), ('mark_my_password_set', null, null), -- about yourself only
  ('owner_firms', 'public.owner_firms()', '{42501}'),
  ('owner_log', 'public.owner_log()', '{42501}'),
  ('owner_create_firm', 'public.owner_create_firm(''Firm C (test)'', ''c@example.test'', ''active'')', '{42501}'),
  ('owner_invite_admin', 'public.owner_invite_admin((select firm from ctx), ''c@example.test'')', '{42501}'),
  ('owner_set_firm_status', 'public.owner_set_firm_status((select firm from ctx), ''paused'', ''test'')', '{42501}'),
  ('claim_ai_request', 'public.claim_ai_request((select job from ctx), (select sample ->> ''purpose'' from plan where t = ''ai_requests''))', '{42501}'),
  ('remove_visit_photo', 'public.remove_visit_photo((select (sample ->> ''id'')::uuid from plan where t = ''visit_photos''))', '{42501}'),
  ('add_job_worker', 'public.add_job_worker(gen_random_uuid(), (select visit from ctx), ''JE'', repeat(''a'', 64), ''v1:'' || repeat(''A'', 24), ''v1:'' || repeat(''A'', 24), ''k1'')', '{42501,P0001}'),
  ('create_quick_job', 'public.create_quick_job((select firm from ctx), ''{"job_type":"asbestos_monitoring","client_name":"Client","job_number":"","address":"1 Test St","state":"MD"}'', ''[]'', null)', '{42501}'),
  ('create_job_from_document', 'public.create_job_from_document((select firm from ctx), (select (sample ->> ''id'')::uuid from plan where t = ''job_documents''), ''{"job_type":"asbestos_monitoring","client_name":"Client","job_number":"","address":"1 Test St","state":"MD"}'', ''[]'')', '{42501,P0001}'),
  ('save_visit_scope', 'public.save_visit_scope((select sample || jsonb_build_object(''id'', gen_random_uuid()) from plan where t = ''visit_scopes''), ''[]'', ''[]'')', '{42501}'),
  ('save_scope_change', 'public.save_scope_change((select sample || jsonb_build_object(''id'', gen_random_uuid()) from plan where t = ''scope_changes''), (select sample || jsonb_build_object(''id'', gen_random_uuid()) from plan where t = ''job_materials''))', '{42501}'),
  ('save_pre_work_inspection', 'public.save_pre_work_inspection((select sample || jsonb_build_object(''id'', gen_random_uuid()) from plan where t = ''pre_work_inspections''), ''[]'')', '{42501}');

do $$
declare who record; c record; missing text; code text; msg text; n int := 0;
begin
  select string_agg(p.proname, ', ') into missing from pg_proc p
  where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
    and not exists (select 1 from calls where f = p.proname);
  if missing is not null then raise exception 'FAIL 2a: functions this test doesn''t know: %. Add them to "calls"', missing; end if;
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

-- 3. Files: every folder, every outsider. Nobody lists, adds to or deletes another firm's files.
do $$
declare who record; b record; n bigint; code text; f text; tries int := 0;
begin
  select string_agg(k.id, ', ') into f from storage.buckets k where k.public or not exists (select 1 from storage.objects o where o.bucket_id = k.id);
  if f is not null then raise exception 'FAIL 3a: public, or no file to test with: %', f; end if;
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
  insert into tried values ('files', tries);
end $$;

-- 4. Signed out: no table and no function at all.
do $$
declare f text;
begin
  select string_agg(c.relname, ', ') into f from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and (has_any_column_privilege('anon', c.oid, 'select, insert, update') or has_table_privilege('anon', c.oid, 'delete'));
  if f is not null then insert into problems values ('A signed-out visitor can reach ' || f); end if;
  select string_agg(p.proname, ', ') into f from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute');
  if f is not null then insert into problems values ('A signed-out visitor can call ' || f); end if;
end $$;

-- 5. Control: asked the same way, the Test firm's admin does see the rows. Without this, a
--    mistake in the test that hides everything from everybody would look like a pass.
do $$
declare p record; n bigint; unseen text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select admin from ctx), 'role', 'authenticated')::text, true);
  for p in select * from plan where t not in ('app_owners', 'app_owner_log') order by t loop
    perform set_config('role', 'authenticated', true);
    execute format('select count(*) from public.%I where %s', p.t, p.target) into n;
    perform set_config('role', 'postgres', true);
    if n = 0 then unseen := concat_ws(', ', unseen, p.t); end if;
  end loop;
  if unseen is not null then insert into problems values ('Control: the Test firm''s own admin can''t see ' || unseen); end if;
end $$;

do $$
declare f text;
begin
  select string_agg(what, E'\n') into f from problems;
  if f is not null then raise exception E'FAIL: every-table isolation\n%', f; end if;
end $$;

select 'PASS: every-table isolation: ' || (select count(*) from plan) || ' tables, 4 outsiders, tried '
  || (select string_agg(n || ' ' || what, ', ' order by what) from tried) as result;

rollback;
