-- Indexes for the invitations table's links to profiles (Supabase performance
-- advisor: foreign keys without an index slow down deletes and lookups).
create index invitations_invited_by_idx on public.invitations (invited_by);
create index invitations_accepted_by_idx on public.invitations (accepted_by);
