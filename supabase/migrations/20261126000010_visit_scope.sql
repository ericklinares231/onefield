-- Morning setup step 3: today's scope, per work area per visit.
--
-- The tech picks what is being removed today from the job's material list,
-- with a removal method from a fixed list. Anything not on the list is typed
-- (what and where) and flagged; it needs a scope change record (approved by,
-- tested or assumed), which also adds it to that work area's list as an
-- "entered by tech" row for the reviewer to confirm.
--
-- A job that came with only an address: the tech enters the material rows on
-- site (with their source); they go into the job's material list as "entered
-- by tech" and straight into today's scope.
--
-- Whether an item is on the list is worked out by the app each time, never
-- stored. Like the rest of morning setup, nothing here can be edited or
-- deleted, and only the tech writes, and only into their own open visit.
--
-- Also: the index the Performance Advisor asked for on visit_log.

-- The missing index for the visit_log -> visits (by firm) link.
create index visit_log_visit_firm_idx on public.visit_log (visit_id, firm_id);

-- So a scope item can only point at a row on the same job's list.
alter table public.job_materials add constraint job_materials_id_job_key unique (id, job_id);

-- One per work area per visit, tied to that work area's briefing.
create table public.visit_scopes (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  briefing_id uuid not null unique,
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  -- "No removal today (prep / setup only)".
  no_removal boolean not null,
  -- The earlier scope for this work area that the screen started from, if any.
  carried_from uuid,
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (id, firm_id),
  unique (id, job_id),
  unique (id, visit_id),
  foreign key (briefing_id, firm_id) references public.visit_briefings (id, firm_id) on delete restrict,
  foreign key (briefing_id, visit_id) references public.visit_briefings (id, visit_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  foreign key (carried_from, job_id) references public.visit_scopes (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0)
);

create index visit_scopes_briefing_firm_idx on public.visit_scopes (briefing_id, firm_id);
create index visit_scopes_briefing_visit_idx on public.visit_scopes (briefing_id, visit_id);
create index visit_scopes_visit_job_idx on public.visit_scopes (visit_id, job_id);
create index visit_scopes_carried_idx on public.visit_scopes (carried_from, job_id);
create index visit_scopes_firm_idx on public.visit_scopes (firm_id);
create index visit_scopes_job_idx on public.visit_scopes (job_id, at desc);
create index visit_scopes_created_by_idx on public.visit_scopes (created_by);

-- What is being removed: a row on the job's material list, or typed in.
create table public.visit_scope_items (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  scope_id uuid not null,
  material_id uuid,
  typed_material text check (typed_material is null or length(trim(typed_material)) between 1 and 200),
  typed_location text check (typed_location is null or length(trim(typed_location)) between 1 and 200),
  removal_method text not null check (removal_method in (
    'wet_scrape', 'mastic_remover_buffer', 'chipping_hammer', 'remove_whole', 'glove_bag', 'other'
  )),
  removal_other text check (removal_other is null or length(trim(removal_other)) between 1 and 200),
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  created_by uuid not null default auth.uid() references public.profiles (id),
  unique (id, firm_id),
  unique (id, job_id),
  -- Each list row is picked at most once per work area per visit.
  unique (scope_id, material_id),
  foreign key (scope_id, firm_id) references public.visit_scopes (id, firm_id) on delete restrict,
  foreign key (scope_id, visit_id) references public.visit_scopes (id, visit_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  foreign key (material_id, job_id) references public.job_materials (id, job_id) on delete restrict,
  -- Exactly one: a list row, or what the tech typed (with where).
  check ((material_id is null) = (typed_material is not null)),
  check ((typed_material is null) = (typed_location is null)),
  check ((removal_method = 'other') = (removal_other is not null)),
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0)
);

create index visit_scope_items_scope_firm_idx on public.visit_scope_items (scope_id, firm_id);
create index visit_scope_items_scope_visit_idx on public.visit_scope_items (scope_id, visit_id);
create index visit_scope_items_visit_job_idx on public.visit_scope_items (visit_id, job_id);
create index visit_scope_items_material_job_idx on public.visit_scope_items (material_id, job_id);
create index visit_scope_items_firm_idx on public.visit_scope_items (firm_id);
create index visit_scope_items_created_by_idx on public.visit_scope_items (created_by);

-- A material removed that isn't on this work area's list: what, where,
-- approved by, tested or assumed. Adds the row to the list (added_material_id).
create table public.scope_changes (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  scope_item_id uuid not null unique,
  material text not null check (length(trim(material)) between 1 and 200),
  location text not null check (length(trim(location)) between 1 and 200),
  approved_by text not null check (length(trim(approved_by)) between 1 and 200),
  basis text not null check (basis in ('tested', 'assumed')),
  basis_note text check (basis_note is null or length(trim(basis_note)) between 1 and 500),
  added_material_id uuid not null unique,
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  created_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (scope_item_id, firm_id) references public.visit_scope_items (id, firm_id) on delete restrict,
  foreign key (scope_item_id, job_id) references public.visit_scope_items (id, job_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  foreign key (added_material_id, job_id) references public.job_materials (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0)
);

create index scope_changes_item_firm_idx on public.scope_changes (scope_item_id, firm_id);
create index scope_changes_item_job_idx on public.scope_changes (scope_item_id, job_id);
create index scope_changes_visit_job_idx on public.scope_changes (visit_id, job_id);
create index scope_changes_material_job_idx on public.scope_changes (added_material_id, job_id);
create index scope_changes_firm_idx on public.scope_changes (firm_id);
create index scope_changes_job_idx on public.scope_changes (job_id);
create index scope_changes_created_by_idx on public.scope_changes (created_by);

-- The server's own save time.
create trigger visit_scopes_stamp before insert on public.visit_scopes
  for each row execute function private.stamp_saved_at();
create trigger visit_scope_items_stamp before insert on public.visit_scope_items
  for each row execute function private.stamp_saved_at();
create trigger scope_changes_stamp before insert on public.scope_changes
  for each row execute function private.stamp_saved_at();

alter table public.visit_scopes enable row level security;
alter table public.visit_scope_items enable row level security;
alter table public.scope_changes enable row level security;
revoke all on public.visit_scopes, public.visit_scope_items, public.scope_changes from anon;
revoke update, delete on public.visit_scopes, public.visit_scope_items, public.scope_changes from authenticated;

-- Office reads the firm's; techs assigned to the job read its scopes (so the
-- next day's tech can start from today's), and everyone reads their own.
create policy "office and assigned techs see scopes"
  on public.visit_scopes for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or created_by = (select auth.uid())
  );

create policy "tech adds a scope to their own open visit"
  on public.visit_scopes for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

create policy "office and assigned techs see scope items"
  on public.visit_scope_items for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or created_by = (select auth.uid())
  );

create policy "tech adds scope items to their own open visit"
  on public.visit_scope_items for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

create policy "office and assigned techs see scope changes"
  on public.scope_changes for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or (select private.is_assigned(job_id))
    or created_by = (select auth.uid())
  );

create policy "tech adds a scope change to their own open visit"
  on public.scope_changes for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_my_open_visit(visit_id))
  );

-- SAVE TODAY'S SCOPE, all or nothing: the scope (first time only), any
-- material rows the tech entered on site, and the items. Saving more items
-- later in the day adds them to the same scope. Ids are made on the phone,
-- so a retry saves nothing twice. Runs with the caller's own permissions, so
-- every rule above (and the material list's own rules) applies.
create function public.save_visit_scope(p_scope jsonb, p_materials jsonb, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  scope_id uuid := (p_scope ->> 'id')::uuid;
begin
  if not exists (select 1 from public.visit_scopes where id = scope_id) then
    insert into public.visit_scopes (
      id, firm_id, job_id, visit_id, briefing_id, at, entered_later, later_reason, no_removal, carried_from
    ) values (
      scope_id,
      (p_scope ->> 'firm_id')::uuid,
      (p_scope ->> 'job_id')::uuid,
      (p_scope ->> 'visit_id')::uuid,
      (p_scope ->> 'briefing_id')::uuid,
      (p_scope ->> 'at')::timestamptz,
      (p_scope ->> 'entered_later')::boolean,
      p_scope ->> 'later_reason',
      (p_scope ->> 'no_removal')::boolean,
      (p_scope ->> 'carried_from')::uuid
    );
  end if;

  insert into public.job_materials (
    id, job_id, firm_id, work_area, material, asbestos_content, category, locations, quantity, unit,
    source, source_detail
  )
  select m.id, m.job_id, m.firm_id, m.work_area, m.material, m.asbestos_content, m.category, m.locations,
         m.quantity, m.unit, 'tech_entered', m.source_detail
  from jsonb_to_recordset(p_materials) as m(
    id uuid, job_id uuid, firm_id uuid, work_area text, material text, asbestos_content text, category text,
    locations text, quantity numeric, unit text, source_detail text
  )
  on conflict (id) do nothing;

  insert into public.visit_scope_items (
    id, firm_id, job_id, visit_id, scope_id, material_id, typed_material, typed_location,
    removal_method, removal_other, at, entered_later, later_reason
  )
  select i.id, i.firm_id, i.job_id, i.visit_id, scope_id, i.material_id, i.typed_material, i.typed_location,
         i.removal_method, i.removal_other, i.at, i.entered_later, i.later_reason
  from jsonb_to_recordset(p_items) as i(
    id uuid, firm_id uuid, job_id uuid, visit_id uuid, material_id uuid, typed_material text,
    typed_location text, removal_method text, removal_other text, at timestamptz, entered_later boolean,
    later_reason text
  )
  on conflict (id) do nothing;
end;
$$;

revoke execute on function public.save_visit_scope(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_visit_scope(jsonb, jsonb, jsonb) to authenticated;

-- SAVE A SCOPE CHANGE, all or nothing: the new "entered by tech" row on the
-- work area's list and the change record. A retry saves nothing twice.
create function public.save_scope_change(p_change jsonb, p_material jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (select 1 from public.scope_changes where id = (p_change ->> 'id')::uuid) then
    return;
  end if;

  insert into public.job_materials (
    id, job_id, firm_id, work_area, material, locations, quantity, unit, source, source_detail
  ) values (
    (p_material ->> 'id')::uuid,
    (p_material ->> 'job_id')::uuid,
    (p_material ->> 'firm_id')::uuid,
    p_material ->> 'work_area',
    p_material ->> 'material',
    p_material ->> 'locations',
    (p_material ->> 'quantity')::numeric,
    p_material ->> 'unit',
    'tech_entered',
    p_material ->> 'source_detail'
  )
  on conflict (id) do nothing;

  insert into public.scope_changes (
    id, firm_id, job_id, visit_id, scope_item_id, material, location, approved_by, basis, basis_note,
    added_material_id, at, entered_later, later_reason
  ) values (
    (p_change ->> 'id')::uuid,
    (p_change ->> 'firm_id')::uuid,
    (p_change ->> 'job_id')::uuid,
    (p_change ->> 'visit_id')::uuid,
    (p_change ->> 'scope_item_id')::uuid,
    p_change ->> 'material',
    p_change ->> 'location',
    p_change ->> 'approved_by',
    p_change ->> 'basis',
    p_change ->> 'basis_note',
    (p_material ->> 'id')::uuid,
    (p_change ->> 'at')::timestamptz,
    (p_change ->> 'entered_later')::boolean,
    p_change ->> 'later_reason'
  );
end;
$$;

revoke execute on function public.save_scope_change(jsonb, jsonb) from public, anon;
grant execute on function public.save_scope_change(jsonb, jsonb) to authenticated;
