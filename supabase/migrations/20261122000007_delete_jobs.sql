-- Deleting a job that never happened (entered by mistake, cancelled before
-- any field work). Admins only. The job's assignments, material list and
-- documents go with it (they were set up to follow the job). The uploaded
-- files are removed from storage by the app right after.
--
-- Field work is never deleted: when visits are added, a rule there will block
-- deleting any job that has one (see docs/decisions.md).

create policy "admins delete jobs"
  on public.jobs for delete to authenticated
  using ((select private.has_role(firm_id, array['admin'])));

-- Admins may remove files from their own firm's document folder (used right
-- after a job is deleted). Nobody else can delete files.
create function private.is_admin_for_path(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.firm_id::text = split_part(object_name, '/', 1)
      and m.user_id = (select auth.uid())
      and m.active
      and m.role = 'admin'
  );
$$;

revoke execute on function private.is_admin_for_path(text) from public, anon;
grant execute on function private.is_admin_for_path(text) to authenticated;

create policy "admins remove their firm's document files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'job-documents' and private.is_admin_for_path(name));
