-- Photo holding folder, tighter (owner, 2026-12-13, after the storage rules review):
-- each part of "incoming/<firm>/<visit>/<photo>.jpg|png" must be a real-shaped id
-- (8-4-4-4-12 lowercase hex), and the uploader must still be an active member of the
-- visit's firm. Before, the photo part could be any 36 hex digits and dashes, and a
-- person removed from the firm with a visit still open could keep uploading there
-- (they could never save a photo: the server and the database refuse it).
-- Same name and signature: the upload and delete rules that use it pick it up as is.
-- Reading a held file now uses it too (before: only "the uploader"), so a removed
-- member can't open the photos they had put there; the app never reads held files.

create or replace function private.is_my_open_visit_incoming(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select object_name ~ '^incoming/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$'
    and exists (
      select 1 from public.visits v
      join public.memberships m on m.firm_id = v.firm_id and m.user_id = v.user_id and m.active
      where v.firm_id::text = split_part(object_name, '/', 2)
        and v.id::text = split_part(object_name, '/', 3)
        and v.user_id = (select auth.uid())
        and v.checked_out_at is null
    );
$$;
revoke execute on function private.is_my_open_visit_incoming(text) from public, anon;
grant execute on function private.is_my_open_visit_incoming(text) to authenticated;

drop policy "a held photo by its uploader; a saved photo by whoever sees its record" on storage.objects;
create policy "a held photo by its uploader in their open visit; a saved photo by whoever sees its record"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'visit-photos'
    and (
      (name like 'incoming/%' and owner_id = (select auth.uid())::text and private.is_my_open_visit_incoming(name))
      or exists (select 1 from public.visit_photos p where p.storage_path = storage.objects.name)
    )
  );
