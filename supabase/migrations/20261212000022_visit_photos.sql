-- Photos on a visit (owner, 2026-12-12): full size, JPEG or PNG, with every
-- piece of hidden detail (GPS, camera, thumbnails) cut out on the phone. Only
-- the "which way is up" setting and colour data may stay.
--
-- The phone can only put a photo in its open visit's holding folder
-- ("incoming/<firm>/<visit>/<photo>.jpg|png", seen only by the uploader). The
-- server checks the file there and alone writes the real photo
-- ("<firm>/<visit>/<photo>.jpg|png") and its record, with the secret key, so
-- the hidden-detail check can't be skipped (security review 2026-12-12). The
-- holding folder is cleared on save and at check-out.
--
-- visit_photos: one row per photo, written only by the server, never edited.
--   The database still checks the visit is the taker's own and open, and the
--   file is in place. The person who took it may remove it while the visit is
--   open (remove_visit_photo): the row stays, marked removed (who, when); the
--   server then deletes the file. A replacement is a new photo.
-- Storage reads: a real photo by whoever can see its record (the firm's office
--   or the taker); a held file only by its uploader.

-- PHOTOS ------------------------------------------------------------------------
create table public.visit_photos (
  id uuid primary key,
  firm_id uuid not null,
  job_id uuid not null,
  visit_id uuid not null,
  -- One of the visit's work areas, or null: not tied to a work area.
  work_area text check (work_area is null or length(trim(work_area)) between 1 and 200),
  where_on_site text not null check (length(trim(where_on_site)) between 1 and 200),
  -- When it was taken: the photo file's own time, or a time the tech typed
  -- (entered later, with a reason). file_taken_at keeps the file's own time
  -- (null when the file has none), so a changed time is shown with the original.
  taken_at timestamptz not null,
  file_taken_at timestamptz,
  entered_later boolean not null default false,
  later_reason text check (later_reason is null or length(later_reason) <= 500),
  content_type text not null check (content_type in ('image/jpeg', 'image/png')),
  bytes integer not null check (bytes between 1 and 52428800),
  storage_path text not null unique,
  saved_at timestamptz not null default now(),
  -- The tech who took it (set by the server, which checked the session).
  created_by uuid not null references public.profiles (id),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id),
  foreign key (visit_id, firm_id) references public.visits (id, firm_id) on delete restrict,
  foreign key (visit_id, job_id) references public.visits (id, job_id) on delete restrict,
  check (not entered_later or length(trim(coalesce(later_reason, ''))) > 0),
  check (entered_later or (file_taken_at is not null and file_taken_at = taken_at)),
  check (storage_path = firm_id::text || '/' || visit_id::text || '/' || id::text
         || case content_type when 'image/png' then '.png' else '.jpg' end),
  check ((removed_at is null) = (removed_by is null))
);

create index visit_photos_visit_idx on public.visit_photos (visit_id, taken_at);
create index visit_photos_visit_job_idx on public.visit_photos (visit_id, job_id);
create index visit_photos_firm_idx on public.visit_photos (firm_id);
create index visit_photos_created_by_idx on public.visit_photos (created_by);
create index visit_photos_removed_by_idx on public.visit_photos (removed_by);

alter table public.visit_photos enable row level security;
revoke all on public.visit_photos from anon;

create policy "office sees firm photos, techs their own"
  on public.visit_photos for select to authenticated
  using (
    (select private.has_role(firm_id, array['admin', 'reviewer']))
    or created_by = (select auth.uid())
  );

-- No insert, update or delete for signed-in people: only the server writes photos.
revoke insert, update, delete on public.visit_photos from authenticated;

-- Even from the server: the visit is the taker's own and still open, the taker
-- is an active member of the firm, a new photo isn't already removed, the file
-- is in place, and the save time is the database's own.
create function private.check_visit_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.visits v
    join public.memberships m on m.firm_id = v.firm_id and m.user_id = v.user_id and m.active
    where v.id = new.visit_id and v.firm_id = new.firm_id and v.user_id = new.created_by and v.checked_out_at is null
  ) then
    raise exception 'Photos are added only to the taker''s own open visit' using errcode = '42501';
  end if;
  if new.removed_at is not null or new.removed_by is not null then
    raise exception 'A new photo can''t already be removed' using errcode = '23514';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'visit-photos' and o.name = new.storage_path) then
    raise exception 'The photo file is not uploaded' using errcode = '23503';
  end if;
  new.saved_at := now();
  return new;
end;
$$;
revoke execute on function private.check_visit_photo() from public, anon, authenticated;

create trigger visit_photos_check
  before insert on public.visit_photos
  for each row execute function private.check_visit_photo();

-- Removing a photo: only the person who took it, only while their visit is
-- open. Safe to repeat. Returns the file for the server to delete.
create function public.remove_visit_photo(p_photo uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  photo record;
begin
  select p.id, p.visit_id, p.storage_path, p.created_by, p.removed_at into photo
  from public.visit_photos p where p.id = p_photo;
  if photo.id is null or photo.created_by <> (select auth.uid()) or not private.is_my_open_visit(photo.visit_id) then
    raise exception 'Only the person who took a photo can remove it, while the visit is open' using errcode = '42501';
  end if;
  if photo.removed_at is null then
    update public.visit_photos set removed_at = now(), removed_by = (select auth.uid()) where id = p_photo;
  end if;
  return photo.storage_path;
end;
$$;
revoke execute on function public.remove_visit_photo(uuid) from public, anon;
grant execute on function public.remove_visit_photo(uuid) to authenticated;

-- STORAGE -----------------------------------------------------------------------
-- Is this a holding-folder path in the signed-in person's own open visit?
-- (Compares as text, so an odd path is simply "no", never an error.)
create function private.is_my_open_visit_incoming(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select object_name ~ '^incoming/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png)$'
    and exists (
      select 1 from public.visits v
      where v.firm_id::text = split_part(object_name, '/', 2)
        and v.id::text = split_part(object_name, '/', 3)
        and v.user_id = (select auth.uid())
        and v.checked_out_at is null
    );
$$;
revoke execute on function private.is_my_open_visit_incoming(text) from public, anon;
grant execute on function private.is_my_open_visit_incoming(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 52428800, array['image/jpeg', 'image/png']);

create policy "tech uploads photos to their open visit's holding folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'visit-photos' and private.is_my_open_visit_incoming(name));

create policy "a held photo by its uploader; a saved photo by whoever sees its record"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'visit-photos'
    and (
      (name like 'incoming/%' and owner_id = (select auth.uid())::text)
      or exists (select 1 from public.visit_photos p where p.storage_path = storage.objects.name)
    )
  );

create policy "uploader deletes a held photo while the visit is open"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'visit-photos'
    and owner_id = (select auth.uid())::text
    and private.is_my_open_visit_incoming(name)
  );
