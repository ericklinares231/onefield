-- Every-table isolation test: another firm's people try everything on a firm's data.
--
-- firm_isolation.sql checks the main tables by hand. This one asks the database for its
-- list of tables, so a new one is tested without anyone remembering to, and fails if it
-- can't be. every_function_isolation.sql does the same for functions and file folders.
--
-- "The firm" is the made-up Test firm of the browser tests (tests/e2e/seed.mjs), which
-- has rows in nearly every table; the empty ones get a row here. Outsiders (invented):
-- an admin, a reviewer and a tech of Firm B, and someone signed in with no firm.
-- Control: the Test firm's own admin can see the rows the outsiders can't.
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
-- Open the visit, a pump and a material again: a closed one is refused to everybody, which
-- would hide a rule that forgot to ask whose it is.
update public.visits set checked_out_at = null, checked_out_saved_at = null, checkout_entered_later = false, checkout_reason = null where id = (select visit from ctx);
update public.air_samples set stopped_at = null, stop_saved_at = null, flow_post_lpm = null, stop_entered_later = false, stop_reason = null
  where visit_id = (select visit from ctx) and purpose <> 'blank';
update public.job_materials set confirmed_at = null, confirmed_by = null where id = (select material from ctx);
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
    execute format('update plan set sample = (select to_jsonb(x) from public.%I x where %s
      order by coalesce(to_jsonb(x) ->> ''visit_id'', to_jsonb(x) ->> ''id'') is not distinct from %L desc, to_jsonb(x) ->> ''stopped_at'' nulls first limit 1) where t = %L',
      p.t, p.target, (select visit from ctx), p.t);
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

-- 2. The change and delete rules by themselves. A statement that names rows is also held back
--    by the table's reading rule, so a change or delete rule open to everybody could hide
--    behind it. Here each rule is asked directly about the Test firm's rows.
do $$
declare who record; r record; n bigint; rules int := 0; admin_can int := 0;
begin
  for who in select * from people union all select null, admin from ctx loop
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    for r in select y.tablename, y.policyname, y.cmd, y.qual, pl.target from pg_policies y join plan pl on pl.t = y.tablename
             where y.schemaname = 'public' and y.cmd in ('UPDATE', 'DELETE', 'ALL') and y.qual is not null loop
      execute format('select count(*) from public.%I where (%s) and (%s)', r.tablename, r.target, r.qual) into n;
      if who.who is null then
        admin_can := admin_can + (n > 0)::int;
      else
        rules := rules + 1;
        if n > 0 then insert into problems values (format('%s passes the %s rule "%s" on %s for %s rows', who.who, r.cmd, r.policyname, r.tablename, n)); end if;
      end if;
    end loop;
  end loop;
  insert into tried values ('change and delete rules', rules);
  -- Control: asked the same way, the Test firm's admin does pass the office's rules.
  if admin_can < 8 then insert into problems values (format('Control: the Test firm''s admin passes only %s change and delete rules', admin_can)); end if;
end $$;

-- 3. Control: asked the same way, the Test firm's admin does see the rows. Without this, a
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
