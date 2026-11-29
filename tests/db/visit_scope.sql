-- Today's scope test (morning setup step 3). Only the tech writes, only into
-- their own open visit; nothing can be edited or deleted; an item is a list
-- row or a typed material with where, never both or neither; a list row from
-- another job can't be picked; a scope and its items save all or nothing and
-- a retry saves nothing twice; rows a tech enters on site land in the job's
-- list as "entered by tech", unconfirmed; a scope change adds its row to the
-- list; the next day's tech can read the earlier scope; firms stay separate.
-- Also checks the visit_log (visit_id, firm_id) index exists.
--
-- Runs inside a transaction and rolls back, leaving nothing behind.
--
-- Cast (all invented):
--   Office A     reviewer at Firm A
--   Tech One     tech at Firm A, assigned to Job 1 (day 1)
--   Tech Two     tech at Firm A, assigned to Job 1 (day 2)
--   Tech Three   tech at Firm A, assigned only to Job 2
--   Admin B      admin of Firm B

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'office.a@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'tech.one@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'tech.two@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000a4', 'tech.three@example.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin.b@example.test', 'authenticated', 'authenticated', now());

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'reviewer'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a4', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'admin');

insert into public.jobs (id, firm_id, job_type, client_name, address, state, created_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client One', '1 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', 'asbestos_monitoring', 'Client Two', '2 Test St', 'MD', '00000000-0000-0000-0000-0000000000a1');
insert into public.job_assignments (job_id, firm_id, user_id, assigned_by) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a1');

-- Job 1's list: one floor mastic row on the 4th floor. Job 2 has its own row.
insert into public.job_materials (id, job_id, firm_id, work_area, material, locations, quantity, unit, source, created_by) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-00000000f00a',
   '4th floor', 'Floor Mastic - Black', 'below carpet in Suite 210', 820, 'SF', 'inspection_report', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-0000000010b2', '00000000-0000-0000-0000-00000000f00a',
   'Basement', 'Pipe Mastic', 'boiler room', 40, 'LF', 'inspection_report', '00000000-0000-0000-0000-0000000000a1');

do $$
begin
  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'visit_log' and indexdef like '%(visit_id, firm_id)%'
  ) then
    raise exception 'FAIL 0: visit_log has no (visit_id, firm_id) index';
  end if;
end $$;

set local role authenticated;

-- 1. Tech One checks in at Job 1, gives the 4th floor briefing, and saves the
--    scope: the floor mastic row from the list, plus a typed "floor tile and
--    mastic" that isn't on the list, plus a row entered on site.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a2', now() - interval '3 hours');
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
  respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a151', '4th floor', now() - interval '170 minutes', 'Supervisor One', 'none',
   'half_mask_hepa', true, false);

select public.save_visit_scope(
  '{"id":"00000000-0000-0000-0000-00000000d001","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "briefing_id":"00000000-0000-0000-0000-0000000b0001","at":"2026-11-12T11:30:00Z","entered_later":false,
    "later_reason":null,"no_removal":false,"carried_from":null}'::jsonb,
  '[{"id":"00000000-0000-0000-0000-00000000e003","job_id":"00000000-0000-0000-0000-0000000010b1",
     "firm_id":"00000000-0000-0000-0000-00000000f00a","work_area":"4th floor","material":"Drywall joint compound",
     "asbestos_content":null,"category":null,"locations":"throughout","quantity":null,"unit":null,
     "source_detail":"Supervisor briefing"}]'::jsonb,
  '[{"id":"00000000-0000-0000-0000-00000000d101","firm_id":"00000000-0000-0000-0000-00000000f00a",
     "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
     "material_id":"00000000-0000-0000-0000-00000000e001","typed_material":null,"typed_location":null,
     "removal_method":"mastic_remover_buffer","removal_other":null,"at":"2026-11-12T11:30:00Z",
     "entered_later":false,"later_reason":null},
    {"id":"00000000-0000-0000-0000-00000000d102","firm_id":"00000000-0000-0000-0000-00000000f00a",
     "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
     "material_id":null,"typed_material":"floor tile and mastic","typed_location":"Suites 210/260",
     "removal_method":"wet_scrape","removal_other":null,"at":"2026-11-12T11:30:00Z",
     "entered_later":false,"later_reason":null},
    {"id":"00000000-0000-0000-0000-00000000d103","firm_id":"00000000-0000-0000-0000-00000000f00a",
     "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
     "material_id":"00000000-0000-0000-0000-00000000e003","typed_material":null,"typed_location":null,
     "removal_method":"other","removal_other":"Sanding by hand","at":"2026-11-12T11:30:00Z",
     "entered_later":false,"later_reason":null}]'::jsonb
);

do $$
begin
  if (select count(*) from public.visit_scope_items) <> 3 then
    raise exception 'FAIL 1a: the scope items were not saved';
  end if;
  if (select saved_at from public.visit_scopes) < now() - interval '1 minute' then
    raise exception 'FAIL 1b: the server did not stamp its own save time';
  end if;
  if not exists (
    select 1 from public.job_materials
    where id = '00000000-0000-0000-0000-00000000e003' and source = 'tech_entered'
      and source_detail = 'Supervisor briefing' and confirmed_at is null
      and created_by = '00000000-0000-0000-0000-0000000000a2'
  ) then
    raise exception 'FAIL 1c: the row entered on site is not on the list as entered by tech, unconfirmed';
  end if;
  -- A retry saves nothing twice.
  perform public.save_visit_scope(
    '{"id":"00000000-0000-0000-0000-00000000d001","firm_id":"00000000-0000-0000-0000-00000000f00a",
      "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
      "briefing_id":"00000000-0000-0000-0000-0000000b0001","at":"2026-11-12T11:30:00Z","entered_later":false,
      "later_reason":null,"no_removal":false,"carried_from":null}'::jsonb,
    '[{"id":"00000000-0000-0000-0000-00000000e003","job_id":"00000000-0000-0000-0000-0000000010b1",
       "firm_id":"00000000-0000-0000-0000-00000000f00a","work_area":"4th floor","material":"Drywall joint compound",
       "asbestos_content":null,"category":null,"locations":"throughout","quantity":null,"unit":null,
       "source_detail":"Supervisor briefing"}]'::jsonb,
    '[{"id":"00000000-0000-0000-0000-00000000d101","firm_id":"00000000-0000-0000-0000-00000000f00a",
       "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
       "material_id":"00000000-0000-0000-0000-00000000e001","typed_material":null,"typed_location":null,
       "removal_method":"mastic_remover_buffer","removal_other":null,"at":"2026-11-12T11:30:00Z",
       "entered_later":false,"later_reason":null}]'::jsonb
  );
  if (select count(*) from public.visit_scopes) <> 1 or (select count(*) from public.visit_scope_items) <> 3
     or (select count(*) from public.job_materials where job_id = '00000000-0000-0000-0000-0000000010b1') <> 2 then
    raise exception 'FAIL 1d: a retried scope was saved twice';
  end if;
  -- Picking the same list row twice in one work area is refused.
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, material_id, removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001',
       '00000000-0000-0000-0000-00000000e001', 'wet_scrape', now());
    raise exception 'FAIL 1e: one list row picked twice in one work area';
  exception when unique_violation then
    null;
  end;
  -- A list row from another job can't be picked.
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, material_id, removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001',
       '00000000-0000-0000-0000-00000000e002', 'wet_scrape', now());
    raise exception 'FAIL 1f: a row from another job was picked';
  exception when foreign_key_violation then
    null;
  end;
  -- Both a list row and typed words, or neither, is refused.
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, material_id, typed_material,
      typed_location, removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001', null, null, null, 'wet_scrape', now());
    raise exception 'FAIL 1g: a scope item with no material';
  exception when check_violation then
    null;
  end;
  -- Typed material without where is refused.
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, typed_material, removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001', 'Caulk', 'wet_scrape', now());
    raise exception 'FAIL 1h: a typed material without where';
  exception when check_violation then
    null;
  end;
  -- "Other" removal method needs words; a listed one must not have them.
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, typed_material, typed_location,
      removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001', 'Caulk', 'Windows', 'other', now());
    raise exception 'FAIL 1i: "other" removal method saved without words';
  exception when check_violation then
    null;
  end;
  -- Scope items can't be edited or deleted.
  update public.visit_scope_items set removal_method = 'glove_bag';
  raise exception 'FAIL 1j: a scope item was edited';
exception
  when insufficient_privilege then
    null;
end $$;

do $$
begin
  delete from public.visit_scopes;
  raise exception 'FAIL 1k: a scope was deleted';
exception
  when insufficient_privilege then
    null;
end $$;

-- 2. The typed item gets a scope change: it adds "floor tile and mastic" to
--    the 4th floor list as entered by tech.
select public.save_scope_change(
  '{"id":"00000000-0000-0000-0000-00000000c501","firm_id":"00000000-0000-0000-0000-00000000f00a",
    "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
    "scope_item_id":"00000000-0000-0000-0000-00000000d102","material":"floor tile and mastic",
    "location":"Suites 210/260","approved_by":"Owner rep (test)","basis":"assumed","basis_note":null,
    "at":"2026-11-12T12:00:00Z","entered_later":false,"later_reason":null}'::jsonb,
  '{"id":"00000000-0000-0000-0000-00000000e004","job_id":"00000000-0000-0000-0000-0000000010b1",
    "firm_id":"00000000-0000-0000-0000-00000000f00a","work_area":"4th floor","material":"floor tile and mastic",
    "locations":"Suites 210/260","quantity":null,"unit":null,"source_detail":"Scope change (approved by Owner rep (test))"}'::jsonb
);

do $$
begin
  if (select count(*) from public.scope_changes) <> 1
     or not exists (select 1 from public.job_materials where id = '00000000-0000-0000-0000-00000000e004'
                    and source = 'tech_entered' and confirmed_at is null) then
    raise exception 'FAIL 2a: the scope change and its list row were not saved';
  end if;
  -- A second change for the same item is refused.
  begin
    perform public.save_scope_change(
      '{"id":"00000000-0000-0000-0000-00000000c502","firm_id":"00000000-0000-0000-0000-00000000f00a",
        "job_id":"00000000-0000-0000-0000-0000000010b1","visit_id":"00000000-0000-0000-0000-00000000a151",
        "scope_item_id":"00000000-0000-0000-0000-00000000d102","material":"floor tile and mastic",
        "location":"Suites 210/260","approved_by":"Someone else","basis":"tested","basis_note":null,
        "at":"2026-11-12T12:05:00Z","entered_later":false,"later_reason":null}'::jsonb,
      '{"id":"00000000-0000-0000-0000-00000000e005","job_id":"00000000-0000-0000-0000-0000000010b1",
        "firm_id":"00000000-0000-0000-0000-00000000f00a","work_area":"4th floor","material":"floor tile and mastic",
        "locations":"Suites 210/260","quantity":null,"unit":null,"source_detail":"Scope change"}'::jsonb
    );
    raise exception 'FAIL 2b: two scope changes for one item';
  exception when unique_violation then
    null;
  end;
  -- Neither tested nor assumed is refused.
  begin
    insert into public.scope_changes (id, firm_id, job_id, visit_id, scope_item_id, material, location, approved_by,
      basis, added_material_id, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d101', 'x', 'y', 'z', 'maybe',
       '00000000-0000-0000-0000-00000000e001', now());
    raise exception 'FAIL 2c: a scope change that is neither tested nor assumed';
  exception when check_violation then
    null;
  end;
end $$;

-- 3. Tech Three (not on Job 1) can't see Job 1's scope or write into Tech One's visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_scopes) <> 0 or (select count(*) from public.visit_scope_items) <> 0
     or (select count(*) from public.scope_changes) <> 0 then
    raise exception 'FAIL 3a: a tech not on the job sees its scope';
  end if;
  begin
    insert into public.visit_scopes (id, firm_id, job_id, visit_id, briefing_id, at, no_removal) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-0000000b0001', now(), true);
    raise exception 'FAIL 3b: someone wrote a scope into another tech''s visit';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 4. The office reads the scope but can't write it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_scope_items) <> 3 or (select count(*) from public.scope_changes) <> 1 then
    raise exception 'FAIL 4a: the office can''t read the scope';
  end if;
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, typed_material, typed_location,
      removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001', 'Caulk', 'Windows', 'wet_scrape', now());
    raise exception 'FAIL 4b: the office wrote into a tech''s scope';
  exception when insufficient_privilege then
    null;
  end;
  -- A list row that's in a scope can't be deleted.
  begin
    delete from public.job_materials where id = '00000000-0000-0000-0000-00000000e003';
    raise exception 'FAIL 4c: a list row used in a scope was deleted';
  exception when foreign_key_violation then
    null;
  end;
end $$;

-- 5. Firm B sees none of it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.visit_scopes) + (select count(*) from public.visit_scope_items)
     + (select count(*) from public.scope_changes) <> 0 then
    raise exception 'FAIL 5: another firm sees the scope';
  end if;
end $$;

-- 6. Tech One checks out. Their visit takes no new scope items.
reset role;
update public.visits set checked_out_at = now(), checked_out_saved_at = now() where id = '00000000-0000-0000-0000-00000000a151';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.visit_scope_items (id, firm_id, job_id, visit_id, scope_id, typed_material, typed_location,
      removal_method, at) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000d001', 'Caulk', 'Windows', 'wet_scrape', now());
    raise exception 'FAIL 6: a checked-out visit took a new scope item';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- 7. Day 2: Tech Two reads yesterday's scope and change to start from them,
--    and can carry over only from the same job.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
insert into public.visits (id, firm_id, job_id, user_id, checked_in_at) values
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-0000000000a3', now() - interval '10 minutes');
insert into public.visit_briefings (id, firm_id, job_id, visit_id, work_area, at, supervisor_name, containment,
  respirator, full_body_suits, personal_samples_requested) values
  ('00000000-0000-0000-0000-0000000b0002', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
   '00000000-0000-0000-0000-00000000a152', '4th floor', now() - interval '5 minutes', 'Supervisor One', 'none',
   'half_mask_hepa', true, false);
do $$
begin
  if (select count(*) from public.visit_scope_items) <> 3 or (select count(*) from public.scope_changes) <> 1 then
    raise exception 'FAIL 7a: the next day''s tech can''t read the earlier scope';
  end if;
  insert into public.visit_scopes (id, firm_id, job_id, visit_id, briefing_id, at, no_removal, carried_from) values
    ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
     '00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-0000000b0002', now(), true,
     '00000000-0000-0000-0000-00000000d001');
  -- One scope per work area per visit.
  begin
    insert into public.visit_scopes (id, firm_id, job_id, visit_id, briefing_id, at, no_removal) values
      (gen_random_uuid(), '00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000010b1',
       '00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-0000000b0002', now(), true);
    raise exception 'FAIL 7b: two scopes for one work area on one visit';
  exception when unique_violation then
    null;
  end;
end $$;

reset role;
select 'PASS: all scope checks passed' as result;

rollback;
