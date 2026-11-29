-- Air samples, step 2: fiber counts (owner, 2026-11-29).
--
-- sample_counts: the PCM fiber count of one sample (fibers counted in so many
--   fields; fields default to 100 on screen, the counter can change it). f/cc
--   is never stored: it's worked out from the count, the sample's litres and
--   the visit's field blanks (lib/calc/fcc.ts).
-- Who counts (owner): the tech who took the sample (also after check-out), or
--   the firm's reviewer or admin.
-- Add-only. A recount is a new row with a reason; the newest count is used and
--   the reviewer sees every one.
-- TEM samples go to a lab; their counts aren't entered here.

-- So a count can point at (sample, firm) together.
alter table public.air_samples add constraint air_samples_id_firm_key unique (id, firm_id);

-- Helper: may the signed-in person count (and see the counts of) this sample?
-- The tech who took it, or the firm's reviewer or admin; active members only.
create function private.can_count_sample(target_sample uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.air_samples s
    where s.id = target_sample
      and (select private.is_member(s.firm_id))
      and (s.created_by = (select auth.uid()) or (select private.has_role(s.firm_id, array['admin', 'reviewer'])))
  );
$$;
revoke execute on function private.can_count_sample(uuid) from public, anon;
grant execute on function private.can_count_sample(uuid) to authenticated;

create table public.sample_counts (
  id uuid primary key,
  firm_id uuid not null,
  sample_id uuid not null,
  -- Fibers as counted: whole or half fibers (NIOSH 7400 counts halves).
  fibers numeric(6, 1) not null check (fibers >= 0 and fibers <= 10000 and fibers * 2 = trunc(fibers * 2)),
  fields integer not null check (fields between 1 and 1000),
  -- Required for a recount (there's already a count for this sample), and only then.
  recount_reason text check (recount_reason is null or length(trim(recount_reason)) between 1 and 500),
  saved_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (sample_id, firm_id) references public.air_samples (id, firm_id) on delete restrict
);

create index sample_counts_sample_idx on public.sample_counts (sample_id, saved_at);
create index sample_counts_firm_idx on public.sample_counts (firm_id);
create index sample_counts_created_by_idx on public.sample_counts (created_by);

alter table public.sample_counts enable row level security;
revoke all on public.sample_counts from anon;

create policy "counters see a sample's counts"
  on public.sample_counts for select to authenticated
  using ((select private.can_count_sample(sample_id)));

create policy "counters add a count"
  on public.sample_counts for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.can_count_sample(sample_id))
  );

revoke update, delete on public.sample_counts from authenticated;

-- The server's own save time; only PCM samples that have stopped (or field
-- blanks) are counted; a recount needs a reason, a first count has none.
create function private.check_sample_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
  earlier boolean;
begin
  new.saved_at := now();
  select a.method, a.purpose, a.stopped_at into s from public.air_samples a where a.id = new.sample_id;
  if s.method <> 'PCM' then
    raise exception 'Only PCM samples are counted here (TEM goes to a lab)' using errcode = '23514';
  end if;
  if s.purpose <> 'blank' and s.stopped_at is null then
    raise exception 'Stop the pump before counting the sample' using errcode = '23514';
  end if;
  -- One count at a time per sample, so two first counts can't both skip the reason.
  perform pg_advisory_xact_lock(hashtextextended(new.sample_id::text, 1));
  earlier := exists (select 1 from public.sample_counts c where c.sample_id = new.sample_id);
  if earlier and new.recount_reason is null then
    raise exception 'A recount needs a reason' using errcode = '23514';
  end if;
  if not earlier and new.recount_reason is not null then
    raise exception 'A first count has no recount reason' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_sample_count() from public, anon, authenticated;

create trigger sample_counts_check
  before insert on public.sample_counts
  for each row execute function private.check_sample_count();
