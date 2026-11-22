-- Supabase created public.rls_auto_enable() with this project. It is the event
-- trigger that turns on row-level security for every new public table, which we
-- want to keep. Nobody needs to call it through the API, so remove that ability
-- (flagged by Supabase's Security Advisor). The trigger itself keeps working.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
