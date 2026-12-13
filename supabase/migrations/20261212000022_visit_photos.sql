-- Photos on a visit (owner, 2026-12-12): full size, JPEG or PNG, with every
-- piece of hidden detail (GPS, camera, thumbnails) cut out on the phone and
-- checked again by the server before the record saves. Only the "which way is
-- up" setting may stay.
--
-- visit_photos: one row per photo, added only to your own open visit, after
--   its file is in storage. Never edited. The person who took it may remove it
--   while the visit is open (remove_visit_photo): the row stays, marked
--   removed (who, when), and the file is deleted. A replacement is a new photo.
-- Storage: private bucket "visit-photos", files at
--   "<firm id>/<visit id>/<photo id>.jpg|png". Upload only into your own open
--   visit's folder; read by the firm's office or the person who uploaded;
--   deleted only by the uploader while the visit is open and only when no live
--   photo record points at the file.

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
  created_by uuid not null default auth.uid() references public.profiles (id),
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

create policy "tech adds a photo to their own open visit"
  on public.visit_photos for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.is_member(firm_id))
    and (select private.is_my_open_visit(visit_id))
    and removed_at is null
  );

revoke update, delete on public.visit_photos from authenticated;

-- The server's own save time, and the file must already be in storage,
-- uploaded by this same person.
create function private.check_visit_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The insert policy's own rule, checked first (this runs as the database owner).
  if not private.is_my_open_visit(new.visit_id) then
    raise exception 'Photos are added only to your own open visit' using errcode = '42501';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'visit-photos' and o.name = new.storage_path and o.owner_id = (select auth.uid())::text
  ) then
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
-- open. Safe to repeat. Returns the file to delete from storage.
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
-- Is this file path in the signed-in person's own open visit's folder?
-- (Compares as text, so an odd path is simply "no", never an error.)
create function private.is_my_open_visit_path(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select object_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png)$'
    and exists (
      select 1 from public.visits v
      where v.firm_id::text = split_part(object_name, '/', 1)
        and v.id::text = split_part(object_name, '/', 2)
        and v.user_id = (select auth.uid())
        and v.checked_out_at is null
    );
$$;
revoke execute on function private.is_my_open_visit_path(text) from public, anon;
grant execute on function private.is_my_open_visit_path(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 52428800, array['image/jpeg', 'image/png']);

create policy "tech uploads photos to their own open visit"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'visit-photos' and private.is_my_open_visit_path(name));

create policy "office and the uploader read photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'visit-photos'
    and (owner_id = (select auth.uid())::text or private.is_office_for_path(name))
  );

create policy "uploader deletes a removed or unsaved photo while the visit is open"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'visit-photos'
    and owner_id = (select auth.uid())::text
    and private.is_my_open_visit_path(name)
    and not exists (
      select 1 from public.visit_photos p
      where p.storage_path = storage.objects.name and p.removed_at is null
    )
  );
