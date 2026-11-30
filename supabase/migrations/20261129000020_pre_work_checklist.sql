-- IH field changes, step 1: pre-work checklist additions (the pilot firm's IH,
-- 2026-11-28; owner's answers 2026-11-29).
--
-- Crew: every new inspection records whether the crew is licensed (yes/no) and
-- how many workers (1-200). Inspections saved before this keep none (null).
-- Checklist: one tap per setup box. "Decon unit built, with signage" and
-- "Negative air installed and exhausting" are replaced by separate boxes (decon
-- unit, signage, negative air machines, exhaust), plus sealing of windows,
-- vents, ducts, light fixtures and sprinkler heads. The two replaced names stay
-- valid on old rows (their words were saved in label_shown) but can't be used
-- on new ones. Only tapped boxes are stored, as before.

-- CREW ---------------------------------------------------------------------------
alter table public.pre_work_inspections
  add column crew_licensed boolean,
  add column worker_count integer check (worker_count between 1 and 200),
  add constraint pre_work_inspections_crew_check check ((crew_licensed is null) = (worker_count is null));

-- Every new inspection answers both.
create function private.require_inspection_crew()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.crew_licensed is null or new.worker_count is null then
    raise exception 'A pre-work inspection records whether the crew is licensed and the number of workers' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger pre_work_inspections_require_crew
  before insert on public.pre_work_inspections
  for each row execute function private.require_inspection_crew();

-- CHECKLIST BOXES ----------------------------------------------------------------
alter table public.pre_work_inspection_items drop constraint pre_work_inspection_items_item_check;
alter table public.pre_work_inspection_items add constraint pre_work_inspection_items_item_check check (item in (
  'containment_built', 'poly_and_barriers', 'decon_units', 'signage',
  'seal_windows', 'seal_vents', 'seal_ducts', 'seal_light_fixtures', 'seal_sprinklers',
  'negative_air_machines', 'exhaust', 'tools_staged', 'removal_equipment', 'hepa_and_water',
  'workers_ppe', 'waste_materials',
  -- Replaced 2026-11-29: kept for inspections saved before then.
  'decon_unit', 'negative_air'
));

create function private.refuse_replaced_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.item in ('decon_unit', 'negative_air') then
    raise exception 'Checklist item % was replaced on 2026-11-29', new.item using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger pre_work_inspection_items_refuse_replaced
  before insert on public.pre_work_inspection_items
  for each row execute function private.refuse_replaced_items();

-- SAVE AN INSPECTION (now with the crew), all or nothing, as before.
create or replace function public.save_pre_work_inspection(p_inspection jsonb, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid := (p_inspection ->> 'id')::uuid;
  new_firm uuid := (p_inspection ->> 'firm_id')::uuid;
begin
  if exists (select 1 from public.pre_work_inspections where id = new_id) then
    return;
  end if;

  insert into public.pre_work_inspections (
    id, firm_id, job_id, visit_id, briefing_id, at, entered_later, later_reason,
    manometer_reading, no_manometer, work_authorized, not_authorized_reason,
    crew_licensed, worker_count
  ) values (
    new_id,
    new_firm,
    (p_inspection ->> 'job_id')::uuid,
    (p_inspection ->> 'visit_id')::uuid,
    (p_inspection ->> 'briefing_id')::uuid,
    (p_inspection ->> 'at')::timestamptz,
    (p_inspection ->> 'entered_later')::boolean,
    p_inspection ->> 'later_reason',
    (p_inspection ->> 'manometer_reading')::numeric,
    (p_inspection ->> 'no_manometer')::boolean,
    (p_inspection ->> 'work_authorized')::boolean,
    p_inspection ->> 'not_authorized_reason',
    (p_inspection ->> 'crew_licensed')::boolean,
    (p_inspection ->> 'worker_count')::integer
  );

  insert into public.pre_work_inspection_items (firm_id, inspection_id, item, result, note, label_shown)
  select new_firm, new_id, i.item, i.result, i.note, i.label_shown
  from jsonb_to_recordset(p_items) as i(item text, result text, note text, label_shown text);
end;
$$;

revoke execute on function public.save_pre_work_inspection(jsonb, jsonb) from public, anon;
grant execute on function public.save_pre_work_inspection(jsonb, jsonb) to authenticated;
