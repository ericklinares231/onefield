-- Two field fixes from the Job F replay (owner, 2026-12-25):
-- 1. A removal method for drywall and plaster: "Cut out in sections, hand tools"
--    (the replay had to use "Other").
-- 2. Sample IDs (MMDDYY-NN) are unique across the whole firm for the day, not only
--    within a job: two jobs on the same day no longer both get 122526-01, so lab
--    paperwork never shows the same ID twice. Numbering continues from the firm's
--    highest number that day. Samples saved before this change keep their IDs
--    (nothing is overwritten); the firm-wide uniqueness covers samples saved from
--    2026-12-25 4:00 PM Eastern on (the only duplicates are two test jobs earlier
--    that day).

alter table public.visit_scope_items drop constraint visit_scope_items_removal_method_check;
alter table public.visit_scope_items add constraint visit_scope_items_removal_method_check
  check (removal_method in (
    'wet_scrape', 'mastic_remover_buffer', 'chipping_hammer', 'remove_whole', 'glove_bag', 'cut_sections', 'other'
  ));

create or replace function private.assign_sample_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  prefix text;
  highest integer;
begin
  -- One numbering per firm: lock the firm (not the job) while picking the next number.
  perform pg_advisory_xact_lock(hashtextextended(new.firm_id::text, 0));
  if new.sample_code is not null then
    return new;
  end if;
  prefix := to_char((coalesce(new.started_at, now()) + make_interval(mins => new.utc_offset_minutes)) at time zone 'UTC', 'MMDDYY');
  select coalesce(max(split_part(sample_code, '-', 2)::integer), 0) into highest
    from public.air_samples
    where firm_id = new.firm_id and split_part(sample_code, '-', 1) = prefix;
  new.sample_code := prefix || '-' || lpad((highest + 1)::text, 2, '0');
  return new;
end;
$$;
revoke execute on function private.assign_sample_code() from public, anon, authenticated;

create unique index air_samples_firm_sample_code_from_2026_12_25
  on public.air_samples (firm_id, sample_code)
  where start_saved_at >= '2026-12-25 16:00:00-05';
